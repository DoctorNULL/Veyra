import type { AuthenticationConfig, SetAuthenticationConfigInput } from "../models/authentication.model.js";
import type { Project } from "../models/project.model.js";
import { buildCookieHeaderValue } from "../cookies/cookieJar.js";
import type { CookieService } from "../cookies/cookie.service.js";
import type { ProjectRepository } from "../repositories/project.repository.js";
import { authenticationConfigSchema } from "../schemas/authentication.schema.js";
import { ValidationError } from "../utils/errors.js";
import { extract } from "../variables/extraction.js";
import { resolveDraft, resolveText, type ResolutionContext } from "../variables/resolver.js";
import { resolveRequestHost } from "../services/requestBuilder.service.js";
import type { HttpExecutorService } from "../services/httpExecutor.service.js";
import { resolveEffectiveVerifyTls } from "../services/tlsResolution.js";
import type { VariableService } from "../services/variable.service.js";

export interface ReauthenticationOutcome {
  succeeded: boolean;
  strategy?: "refresh" | "login" | "fallback";
}

/**
 * Login/refresh/fallback orchestration (spec Section 18, Phase 5).
 *
 * Deliberately never calls `ExecuteService` — if it did, and `ExecuteService`
 * calls back into this service for header injection/401-retry (which it
 * does), a login request that itself 401s could recurse forever. Instead
 * this dispatches login/refresh/fallback requests directly against
 * `HttpExecutorService`, reusing the same resolve → dispatch → extract →
 * upsert primitives `ExecuteService` uses, just without ever routing back
 * through it.
 */
export class AuthenticationService {
  constructor(
    private readonly repository: ProjectRepository,
    private readonly executor: HttpExecutorService,
    private readonly variableService: VariableService,
    private readonly cookieService: CookieService
  ) {}

  async getConfig(projectSlug: string): Promise<AuthenticationConfig | null> {
    const project = await this.repository.read(projectSlug);
    return project.authentication;
  }

  async setConfig(projectSlug: string, input: SetAuthenticationConfigInput): Promise<AuthenticationConfig> {
    const project = await this.repository.read(projectSlug);

    for (const requestId of [input.loginRequestId, input.refreshRequestId, input.fallbackLoginRequestId]) {
      if (requestId && !project.requests.some((r) => r.id === requestId)) {
        throw new ValidationError(`Request "${requestId}" was not found`);
      }
    }

    const config = authenticationConfigSchema.parse(input);
    project.authentication = config;
    project.updatedAt = new Date().toISOString();
    await this.repository.update(project);
    return config;
  }

  async clearConfig(projectSlug: string): Promise<void> {
    const project = await this.repository.read(projectSlug);
    project.authentication = null;
    project.updatedAt = new Date().toISOString();
    await this.repository.update(project);
  }

  /**
   * Resolves the configured injection's value (e.g. `Bearer $ACCESS_TOKEN$`)
   * against the project's current variables, tagged with where it goes
   * (header / query param / body field). `null` when auth isn't enabled.
   * Accepts an external cache so a caller resolving the rest of the draft in
   * the same execution shares it (spec Section 14's memoization guarantee).
   */
  buildInjection(
    project: Project,
    cache?: Map<string, string>
  ): { location: AuthenticationConfig["injectionLocation"]; name: string; value: string } | null {
    const config = project.authentication;
    if (!config || !config.enabled) {
      return null;
    }

    const context: ResolutionContext = {
      variables: project.variables,
      activeEnvironmentId: project.activeEnvironmentId
    };

    return {
      location: config.injectionLocation,
      name: config.injectionName,
      value: resolveText(config.injectionValueTemplate, context, cache)
    };
  }

  /**
   * Tries refresh → login → fallback, in that order, skipping unset ones —
   * stops at the first strategy that populates `tokenVariableName`. Each
   * attempt re-reads the project fresh, so a later strategy sees variables
   * written by an earlier one.
   */
  async reauthenticate(projectSlug: string): Promise<ReauthenticationOutcome> {
    const project = await this.repository.read(projectSlug);
    const config = project.authentication;
    if (!config) {
      return { succeeded: false };
    }

    const attempts: Array<{ requestId: string | null; strategy: ReauthenticationOutcome["strategy"] }> = [
      { requestId: config.refreshRequestId, strategy: "refresh" },
      { requestId: config.loginRequestId, strategy: "login" },
      { requestId: config.fallbackLoginRequestId, strategy: "fallback" }
    ];

    for (const attempt of attempts) {
      if (!attempt.requestId) {
        continue;
      }
      const succeeded = await this.dispatchAuthRequest(projectSlug, attempt.requestId, config.tokenVariableName);
      if (succeeded) {
        return { succeeded: true, strategy: attempt.strategy };
      }
    }

    return { succeeded: false };
  }

  /** Runs one login/refresh/fallback request end to end; true only if it populated `tokenVariableName`. */
  private async dispatchAuthRequest(
    projectSlug: string,
    requestId: string,
    tokenVariableName: string
  ): Promise<boolean> {
    const project = await this.repository.read(projectSlug);
    const authRequest = project.requests.find((r) => r.id === requestId);
    if (!authRequest || authRequest.extractionRules.length === 0) {
      return false;
    }

    const context: ResolutionContext = {
      variables: project.variables,
      activeEnvironmentId: project.activeEnvironmentId
    };
    const cache = new Map<string, string>();
    const defaultHeaders = project.settings.defaultHeaders.map((header) => ({
      ...header,
      value: resolveText(header.value, context, cache)
    }));

    // Auth requests themselves are never auth-injected (that's the recursion
    // this class exists to avoid) but they still carry the cookie jar, since
    // some login flows depend on a CSRF/session cookie already present.
    const host = resolveRequestHost(authRequest.baseUrl, authRequest.route, authRequest.pathParams, authRequest.queryParams);
    if (host) {
      const cookieHeader = buildCookieHeaderValue(project.cookies, host.hostname, host.path, host.isSecureContext);
      if (cookieHeader) {
        defaultHeaders.push({ id: "cookie-jar", name: "Cookie", value: cookieHeader, enabled: true });
      }
    }

    const resolvedDraft = resolveDraft(authRequest, context, cache);
    const activeEnvironment = project.environments.find((e) => e.id === project.activeEnvironmentId) ?? null;
    const verifyTls = resolveEffectiveVerifyTls(
      project.settings.verifyTls,
      activeEnvironment?.verifyTls,
      authRequest.verifyTls
    );
    const result = await this.executor.execute(resolvedDraft, {
      timeoutMs: project.settings.requestTimeoutMs,
      followRedirects: project.settings.followRedirects,
      verifyTls,
      defaultHeaders
    });

    if (result.response?.setCookies && result.response.setCookies.length > 0) {
      await this.cookieService.captureFromResponse(projectSlug, result.response.setCookies);
    }

    if (!result.ok || !result.response || result.response.statusCode >= 400) {
      return false;
    }

    const outcomes = extract(result.response.body, authRequest.extractionRules);
    let captured = false;
    for (const outcome of outcomes) {
      if (outcome.value !== undefined) {
        await this.variableService.upsertByName(projectSlug, outcome.variableName, outcome.value);
        if (outcome.variableName === tokenVariableName) {
          captured = true;
        }
      }
    }
    return captured;
  }
}
