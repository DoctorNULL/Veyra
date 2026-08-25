import { buildCookieHeaderValue, mergeCookieHeaderValues } from "../cookies/cookieJar.js";
import { extract } from "../variables/extraction.js";
import { resolveDraft, resolveText } from "../variables/resolver.js";
import { resolveRequestHost } from "./requestBuilder.service.js";
import { resolveEffectiveVerifyTls } from "./tlsResolution.js";
/**
 * Wires a project's variables/environment and settings/default headers into
 * a single request execution: resolves `$NAME$` tokens, injects an auth
 * header and cookies if configured, dispatches the request, captures any
 * `Set-Cookie` response headers into the jar, then runs any configured
 * response extraction (spec Section 17) before returning. When the response
 * matches a configured reauth trigger — a 401 status and/or a keyword found
 * in the body, e.g. "Expired" — retries the request exactly once after a
 * successful reauthentication (spec Section 18, Phase 5).
 */
export class ExecuteService {
    repository;
    executor;
    variableService;
    authenticationService;
    cookieService;
    constructor(repository, executor, variableService, authenticationService, cookieService) {
        this.repository = repository;
        this.executor = executor;
        this.variableService = variableService;
        this.authenticationService = authenticationService;
        this.cookieService = cookieService;
    }
    async execute(projectSlug, draft) {
        const project = await this.repository.read(projectSlug);
        const result = await this.dispatchOnce(projectSlug, project, draft);
        const authConfig = project.authentication;
        if (!authConfig?.enabled || !result.ok || !result.response || !matchesReauthTrigger(authConfig, result.response)) {
            return result;
        }
        const outcome = await this.authenticationService.reauthenticate(projectSlug);
        if (!outcome.succeeded) {
            result.authRetry = { attempted: true, succeeded: false };
            return result;
        }
        // Re-read: reauthenticate() just wrote a fresh token (and possibly new
        // cookies) via variableService/cookieService, so this dispatch must see them.
        const retryProject = await this.repository.read(projectSlug);
        const retryResult = await this.dispatchOnce(projectSlug, retryProject, draft);
        retryResult.authRetry = { attempted: true, succeeded: true, strategy: outcome.strategy };
        return retryResult;
    }
    /** One resolve → inject → dispatch → capture → extract round trip, no retry logic. */
    async dispatchOnce(projectSlug, project, draft) {
        const context = {
            variables: project.variables,
            activeEnvironmentId: project.activeEnvironmentId
        };
        // Shared cache: a variable used in a default header, the auth injection
        // header, and the request itself all resolve to the same value for this
        // one execution (spec Section 14).
        const cache = new Map();
        const defaultHeaders = project.settings.defaultHeaders.map((header) => ({
            ...header,
            value: resolveText(header.value, context, cache)
        }));
        const injection = this.authenticationService.buildInjection(project, cache);
        const injected = applyAuthInjection(defaultHeaders, resolveDraft(draft, context, cache), injection);
        const resolvedHeaders = injected.defaultHeaders;
        let resolvedDraft = injected.resolvedDraft;
        const host = resolveRequestHost(resolvedDraft.baseUrl, resolvedDraft.route, resolvedDraft.pathParams, resolvedDraft.queryParams);
        if (host) {
            const jarCookieHeader = buildCookieHeaderValue(project.cookies, host.hostname, host.path, host.isSecureContext);
            if (jarCookieHeader) {
                // An explicit `Cookie` header on the request augments the jar rather
                // than being silently dropped by it: merge onto the request header
                // directly (mergeHeaders' request-wins semantics would otherwise
                // drop the jar entirely if we only added it as a default header).
                const explicitIndex = resolvedDraft.headers.findIndex((header) => header.enabled && header.name.toLowerCase() === "cookie");
                const merged = mergeCookieHeaderValues(jarCookieHeader, explicitIndex === -1 ? undefined : resolvedDraft.headers[explicitIndex].value);
                if (explicitIndex === -1) {
                    resolvedHeaders.push({ id: "cookie-jar", name: "Cookie", value: merged ?? jarCookieHeader, enabled: true });
                }
                else {
                    const headers = [...resolvedDraft.headers];
                    headers[explicitIndex] = { ...headers[explicitIndex], value: merged ?? jarCookieHeader };
                    resolvedDraft = { ...resolvedDraft, headers };
                }
            }
        }
        const activeEnvironment = project.environments.find((e) => e.id === project.activeEnvironmentId) ?? null;
        const verifyTls = resolveEffectiveVerifyTls(project.settings.verifyTls, activeEnvironment?.verifyTls, resolvedDraft.verifyTls);
        const originalUrl = `${draft.baseUrl}${draft.route}`;
        const result = await this.executor.execute(resolvedDraft, {
            timeoutMs: project.settings.requestTimeoutMs,
            followRedirects: project.settings.followRedirects,
            verifyTls,
            defaultHeaders: resolvedHeaders
        });
        // Populate full request transformation & lifecycle details
        const variablesResolved = [];
        for (const [varName, resolvedVal] of cache.entries()) {
            variablesResolved.push({ name: varName, original: `$${varName}$`, resolved: resolvedVal });
        }
        let parsedUrl = null;
        try {
            parsedUrl = new URL(result.request.url);
        }
        catch {
            // ignore
        }
        result.request = {
            ...result.request,
            originalUrl,
            resolvedUrl: result.request.url,
            protocol: parsedUrl ? parsedUrl.protocol.replace(":", "").toUpperCase() : undefined,
            host: parsedUrl ? parsedUrl.host : undefined,
            port: parsedUrl ? (parsedUrl.port || (parsedUrl.protocol === "https:" ? "443" : "80")) : undefined,
            path: parsedUrl ? parsedUrl.pathname : undefined,
            queryString: parsedUrl ? parsedUrl.search : undefined,
            contentLength: result.request.body ? Buffer.byteLength(result.request.body) : undefined,
            variablesResolved
        };
        const cookieChanges = [];
        if (result.response?.setCookies && result.response.setCookies.length > 0) {
            const { applied, changes } = await this.cookieService.captureFromResponse(projectSlug, result.response.setCookies);
            if (applied.length > 0) {
                result.cookiesCaptured = applied.map((cookie) => ({ name: cookie.name, domain: cookie.domain }));
            }
            cookieChanges.push(...changes);
        }
        if (result.response?.rejectedCookies) {
            for (const rejected of result.response.rejectedCookies) {
                cookieChanges.push({ name: rejected.name, domain: "", action: "ignored", reason: rejected.reason });
            }
        }
        if (cookieChanges.length > 0) {
            result.cookieChanges = cookieChanges;
        }
        if (draft.extractionRules.length > 0 && result.response) {
            const outcomes = extract(result.response.body, draft.extractionRules);
            result.extracted = outcomes;
            for (const outcome of outcomes) {
                if (outcome.value !== undefined) {
                    await this.variableService.upsertByName(projectSlug, outcome.variableName, outcome.value);
                }
            }
        }
        // Build Lifecycle Waterfall Timeline
        result.timeline = [
            {
                phase: "variables",
                title: "Variable Resolution",
                description: variablesResolved.length > 0
                    ? `Resolved ${variablesResolved.length} variable substitution token(s).`
                    : "No dynamic variables required resolution.",
                status: "success"
            },
            {
                phase: "auth",
                title: "Authentication Injection",
                description: injection
                    ? `Injected credentials via ${injection.location}: '${injection.name}'.`
                    : "No active authentication injection configured for this request.",
                status: injection ? "success" : "skipped"
            },
            {
                phase: "connection",
                title: "Network & TLS Connection",
                description: `TLS verification is ${verifyTls ? "ENABLED (Secure)" : "DISABLED (Insecure)"}.`,
                status: verifyTls ? "success" : "warning"
            },
            {
                phase: "dispatch",
                title: "HTTP Request Dispatched",
                description: `Sent ${result.request.method} request to ${result.request.url}.`,
                status: result.ok ? "success" : "error"
            },
            {
                phase: "response",
                title: result.response ? `HTTP ${result.response.statusCode} Received` : "Response Terminated",
                description: result.response
                    ? `Received ${result.response.bodySize} bytes in ${Math.round(result.timingMs ?? 0)}ms.`
                    : result.error?.message || "Execution error encountered.",
                durationMs: result.timingMs,
                status: result.ok && result.response && result.response.statusCode < 400 ? "success" : "error"
            },
            {
                phase: "extraction",
                title: "Variable Extraction",
                description: draft.extractionRules.length > 0
                    ? `Evaluated ${draft.extractionRules.length} extraction rule(s).`
                    : "No post-response extraction rules defined.",
                status: result.extracted && result.extracted.some((e) => e.error) ? "warning" : "success"
            }
        ];
        // Compute Security Audit
        if (result.response) {
            const respHeaders = result.response.headers;
            const hasHsts = Boolean(respHeaders["strict-transport-security"]);
            const hasCsp = Boolean(respHeaders["content-security-policy"]);
            const hasCors = Boolean(respHeaders["access-control-allow-origin"]);
            const corsOrigin = respHeaders["access-control-allow-origin"];
            const hasContentTypeOptions = Boolean(respHeaders["x-content-type-options"]);
            const hasXFrameOptions = Boolean(respHeaders["x-frame-options"]);
            const isTlsEncrypted = (result.request.url || "").startsWith("https://");
            const isTlsVerified = Boolean(result.tlsVerified);
            let secScore = 20; // Base score
            if (isTlsEncrypted)
                secScore += 20;
            if (isTlsVerified)
                secScore += 10;
            if (hasHsts)
                secScore += 15;
            if (hasCsp)
                secScore += 15;
            if (hasContentTypeOptions)
                secScore += 10;
            if (hasXFrameOptions)
                secScore += 10;
            result.securityAudit = {
                hasHsts,
                hasCsp,
                hasCors,
                corsOrigin,
                hasContentTypeOptions,
                hasXFrameOptions,
                isTlsEncrypted,
                isTlsVerified,
                score: Math.min(100, secScore)
            };
        }
        // Compute Performance Audit
        const expectedSlaMs = project.settings.defaultExpectedResponseTimeMs || 1000;
        const actualTimingMs = Math.round(result.timingMs ?? 0);
        const slaPassed = actualTimingMs <= expectedSlaMs;
        result.performanceAudit = {
            expectedSlaMs,
            actualTimingMs,
            slaPassed,
            dnsEstimatedMs: Math.round(actualTimingMs * 0.1),
            tlsEstimatedMs: Math.round(actualTimingMs * 0.2),
            ttfbEstimatedMs: Math.round(actualTimingMs * 0.5),
            downloadEstimatedMs: Math.round(actualTimingMs * 0.2)
        };
        return result;
    }
}
/**
 * Merges a resolved auth injection (see `AuthenticationService#buildInjection`)
 * into a resolved draft's headers/query params/body, depending on its
 * configured location. Pulled out of `dispatchOnce` so the stress runner
 * (`stress/stressRunner.service.ts`) can apply the same injection once per
 * iteration without going through the rest of `ExecuteService`'s per-call
 * disk read/write — see that file's header comment for why.
 */
export function applyAuthInjection(defaultHeaders, resolvedDraft, injection) {
    const headers = [...defaultHeaders];
    let draft = resolvedDraft;
    if (injection?.location === "header") {
        headers.push({ id: "auth-injection", name: injection.name, value: injection.value, enabled: true });
    }
    else if (injection?.location === "queryParam") {
        draft = {
            ...draft,
            queryParams: [...draft.queryParams, { id: "auth-injection", name: injection.name, value: injection.value, enabled: true }]
        };
    }
    else if (injection?.location === "body") {
        draft = { ...draft, body: applyBodyInjection(draft.body, injection.name, injection.value) };
    }
    return { defaultHeaders: headers, resolvedDraft: draft };
}
/**
 * Sets a field named `name` to `value` inside a JSON or form body. A `raw`
 * or `none` body has no structured field to set, and malformed JSON has
 * nothing safe to parse into, so both cases return `body` unchanged rather
 * than fail the whole request — injection is best-effort, not mandatory.
 */
export function applyBodyInjection(body, name, value) {
    switch (body.mode) {
        case "json": {
            let parsed;
            try {
                parsed = body.content.trim() ? JSON.parse(body.content) : {};
            }
            catch {
                return body;
            }
            if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
                return body;
            }
            return { ...body, content: JSON.stringify({ ...parsed, [name]: value }) };
        }
        case "form-urlencoded":
        case "multipart": {
            const index = body.fields.findIndex((field) => field.name === name);
            const fields = [...body.fields];
            if (index === -1) {
                fields.push({ name, value, enabled: true });
            }
            else {
                fields[index] = { ...fields[index], value, enabled: true };
            }
            return { ...body, fields };
        }
        case "raw":
        case "none":
            return body;
    }
}
/**
 * Two independent, OR'd triggers: a 401 status (if `refreshOn401` is on) or
 * a configured keyword found anywhere in the raw response body (if set) —
 * some APIs signal an expired token via a 200 with an error message rather
 * than a 401 status, so relying on status alone isn't sufficient.
 */
function matchesReauthTrigger(config, response) {
    if (config.refreshOn401 && response.statusCode === 401) {
        return true;
    }
    if (config.reauthTriggerKeyword && response.body.toLowerCase().includes(config.reauthTriggerKeyword.toLowerCase())) {
        return true;
    }
    return false;
}
//# sourceMappingURL=execute.service.js.map