import crypto from "node:crypto";
import type { AuthenticationService } from "../authentication/authentication.service.js";
import { buildCookieHeaderValue } from "../cookies/cookieJar.js";
import type {
  StressConfig,
  StressMetricsSnapshot,
  StressResultRow,
  StressRunDetail,
  StressRunSummary,
  StressTrendResult
} from "../models/stressTest.model.js";
import type { Project } from "../models/project.model.js";
import type { Request } from "../schemas/request.schema.js";
import type { ProjectRepository } from "../repositories/project.repository.js";
import type { StressRunRepository } from "../repositories/stressRun.repository.js";
import { applyAuthInjection } from "../services/execute.service.js";
import type { HttpExecutorService } from "../services/httpExecutor.service.js";
import { resolveRequestHost, toExecuteInput } from "../services/requestBuilder.service.js";
import { resolveEffectiveVerifyTls } from "../services/tlsResolution.js";
import { NotFoundError } from "../utils/errors.js";
import { resolveDraft, resolveText, type ResolutionContext } from "../variables/resolver.js";
import { patternDurationSec, targetConcurrencyAt } from "./loadPattern.js";
import { computePercentiles, computeSnapshot, detectP99Regression } from "./metrics.js";

const CONCURRENCY_TICK_MS = 200;
const METRICS_TICK_MS = 1000;

export type RunEvent =
  | { type: "snapshot"; snapshot: StressMetricsSnapshot }
  | { type: "finished"; summary: StressRunSummary }
  | { type: "error"; message: string };

interface RunHandle {
  stopped: boolean;
  status: "running" | "completed" | "stopped" | "failed";
  subscribers: Set<(event: RunEvent) => void>;
}

/**
 * Drives an async load-generation run and streams live metrics to subscribers
 * (the SSE controller). Deliberately does NOT go through `ExecuteService`: that
 * method re-reads project.json from disk every call and, when the request has
 * extraction rules, writes it back via an atomic file write every call too —
 * fine for an occasional send or a small Phase 6 test batch, but at load-test
 * volume (hundreds of requests/sec) that would turn the load generator into a
 * disk-I/O benchmark instead of a network one. Instead this reads the project
 * once, resolves auth once (`authenticationService.reauthenticate()` +
 * `buildInjection()` — both already safe to call outside `ExecuteService`),
 * snapshots the cookie-jar header once, and dispatches every iteration via the
 * bare `HttpExecutorService` + the same `applyAuthInjection` helper
 * `ExecuteService#dispatchOnce` uses. No extraction/cookie-capture/reauth
 * mid-run — a documented scope limit, same style as Phase 5/6's other
 * deferred-scope notes.
 */
export class StressRunnerService {
  private readonly handles = new Map<string, RunHandle>();

  constructor(
    private readonly repository: ProjectRepository,
    private readonly authenticationService: AuthenticationService,
    private readonly executor: HttpExecutorService,
    private readonly stressRunRepository: StressRunRepository
  ) {}

  async startRun(projectSlug: string, stressConfigId: string): Promise<{ runId: string }> {
    const project = await this.repository.read(projectSlug);
    const config = project.stressConfigurations.find((c) => c.id === stressConfigId);
    if (!config) {
      throw new NotFoundError(`Stress config "${stressConfigId}" was not found`);
    }
    const request = project.requests.find((r) => r.id === config.requestId);
    if (!request) {
      throw new NotFoundError(`Request "${config.requestId}" was not found`);
    }

    if (project.authentication?.enabled) {
      // Best-effort: a run against an unauthenticated target just proceeds
      // without a token rather than failing to start.
      await this.authenticationService.reauthenticate(projectSlug);
    }
    const workingProject = await this.repository.read(projectSlug);
    const activeEnvironment =
      workingProject.environments.find((e) => e.id === workingProject.activeEnvironmentId) ?? null;
    const verifyTls = resolveEffectiveVerifyTls(
      workingProject.settings.verifyTls,
      activeEnvironment?.verifyTls,
      request.verifyTls
    );

    const runId = crypto.randomUUID();
    const startedAt = new Date().toISOString();
    this.stressRunRepository.createRun({
      id: runId,
      projectSlug,
      stressConfigId: config.id,
      stressConfigName: config.name,
      requestId: request.id,
      pattern: config.pattern,
      startedAt,
      tlsVerified: verifyTls
    });

    const handle: RunHandle = { stopped: false, status: "running", subscribers: new Set() };
    this.handles.set(runId, handle);

    // Fire-and-forget: runLoop() catches its own errors internally and always
    // leaves the run in a terminal persisted state, so nothing here awaits it.
    void this.runLoop(runId, projectSlug, config, workingProject, request, handle);

    return { runId };
  }

  stopRun(projectSlug: string, runId: string): boolean {
    const run = this.stressRunRepository.getRun(runId);
    if (!run || run.projectSlug !== projectSlug) {
      throw new NotFoundError(`Stress run "${runId}" was not found`);
    }
    const handle = this.handles.get(runId);
    if (!handle || handle.status !== "running") {
      return false;
    }
    handle.stopped = true;
    return true;
  }

  /** `null` means the run is no longer in flight — the caller should fetch its persisted final state instead. */
  subscribe(runId: string, onEvent: (event: RunEvent) => void): (() => void) | null {
    const handle = this.handles.get(runId);
    if (!handle) {
      return null;
    }
    handle.subscribers.add(onEvent);
    return () => handle.subscribers.delete(onEvent);
  }

  async listRuns(projectSlug: string, limit?: number): Promise<StressRunSummary[]> {
    return this.stressRunRepository.listRuns(projectSlug, limit);
  }

  async getRun(projectSlug: string, runId: string): Promise<StressRunDetail> {
    const run = this.stressRunRepository.getRun(runId);
    if (!run || run.projectSlug !== projectSlug) {
      throw new NotFoundError(`Stress run "${runId}" was not found`);
    }
    return run;
  }

  async getResults(projectSlug: string, runId: string): Promise<StressResultRow[]> {
    const run = this.stressRunRepository.getRun(runId);
    if (!run || run.projectSlug !== projectSlug) {
      throw new NotFoundError(`Stress run "${runId}" was not found`);
    }
    return this.stressRunRepository.listResults(runId);
  }

  /** Chronological run history for one config, plus a p99-regression flag (Phase 9 trend view). */
  async getTrend(projectSlug: string, stressConfigId: string, limit?: number): Promise<StressTrendResult> {
    const project = await this.repository.read(projectSlug);
    if (!project.stressConfigurations.some((c) => c.id === stressConfigId)) {
      throw new NotFoundError(`Stress config "${stressConfigId}" was not found`);
    }
    const runs = this.stressRunRepository.listRunsForConfig(stressConfigId, limit);
    return { runs, p99Degraded: detectP99Regression(runs) };
  }

  private async runLoop(
    runId: string,
    projectSlug: string,
    config: StressConfig,
    project: Project,
    request: Request,
    handle: RunHandle
  ): Promise<void> {
    try {
      await this.runLoopUnsafe(runId, projectSlug, config, project, request, handle);
    } catch (error) {
      // An unexpected internal error (as opposed to a per-request network
      // failure, which HttpExecutorService already turns into a StressResultRow
      // rather than a throw) must still leave the persisted run in a terminal
      // state — otherwise it stays "running" forever with no way to stop it.
      handle.status = "failed";
      this.stressRunRepository.finishRun(runId, {
        status: "failed",
        finishedAt: new Date().toISOString(),
        totalCount: 0,
        errorCount: 0,
        rpsAvg: null,
        p50Ms: null,
        p95Ms: null,
        p99Ms: null,
        maxConcurrencyReached: 0,
        alertTriggered: false
      });
      const message = error instanceof Error ? error.message : "Unknown error";
      for (const subscriber of handle.subscribers) {
        subscriber({ type: "error", message });
      }
      this.handles.delete(runId);
    }
  }

  private async runLoopUnsafe(
    runId: string,
    projectSlug: string,
    config: StressConfig,
    project: Project,
    request: Request,
    handle: RunHandle
  ): Promise<void> {
    const context: ResolutionContext = { variables: project.variables, activeEnvironmentId: project.activeEnvironmentId };
    const authCache = new Map<string, string>();
    const injection = this.authenticationService.buildInjection(project, authCache);
    const settings = project.settings;
    const baseHeaders = settings.defaultHeaders.map((h) => ({ ...h, value: resolveText(h.value, context, authCache) }));

    // Resolved once for the whole run (same rationale as auth/cookies below —
    // see the class header comment) rather than per-dispatch.
    const activeEnvironment = project.environments.find((e) => e.id === project.activeEnvironmentId) ?? null;
    const verifyTls = resolveEffectiveVerifyTls(settings.verifyTls, activeEnvironment?.verifyTls, request.verifyTls);

    const draftTemplate = toExecuteInput(request);
    const preview = resolveDraft(draftTemplate, context, new Map());
    const host = resolveRequestHost(preview.baseUrl, preview.route, preview.pathParams, preview.queryParams);
    const cookieHeaderValue = host
      ? buildCookieHeaderValue(project.cookies, host.hostname, host.path, host.isSecureContext)
      : undefined;
    if (cookieHeaderValue) {
      baseHeaders.push({ id: "cookie-jar", name: "Cookie", value: cookieHeaderValue, enabled: true });
    }

    const totalDurationSec = patternDurationSec(config.pattern);
    const runStart = performance.now();
    const elapsedSec = () => (performance.now() - runStart) / 1000;

    let sequence = 0;
    let activeWorkers = 0;
    let maxConcurrencyReached = 0;
    let sinceLastSnapshot: StressResultRow[] = [];
    const workerPromises = new Set<Promise<void>>();

    const dispatchOne = async (): Promise<void> => {
      const seq = ++sequence;
      const draft = resolveDraft(draftTemplate, context, new Map());
      const { defaultHeaders, resolvedDraft } = applyAuthInjection(baseHeaders, draft, injection);
      const result = await this.executor.execute(resolvedDraft, {
        timeoutMs: settings.requestTimeoutMs,
        followRedirects: settings.followRedirects,
        verifyTls,
        defaultHeaders
      });
      const row: StressResultRow = {
        sequence: seq,
        ok: result.ok,
        statusCode: result.response?.statusCode ?? null,
        timingMs: result.timingMs ?? null,
        errorType: result.error?.type ?? null,
        errorMessage: result.error?.message ?? null
      };
      sinceLastSnapshot.push(row);
    };

    const worker = async (): Promise<void> => {
      activeWorkers++;
      maxConcurrencyReached = Math.max(maxConcurrencyReached, activeWorkers);
      try {
        while (!handle.stopped && elapsedSec() < totalDurationSec && activeWorkers <= targetConcurrencyAt(config.pattern, elapsedSec())) {
          await dispatchOne();
        }
      } finally {
        activeWorkers--;
      }
    };

    const spawnWorker = () => {
      const p = worker().finally(() => workerPromises.delete(p));
      workerPromises.add(p);
    };

    const concurrencyTimer = setInterval(() => {
      if (handle.stopped || elapsedSec() >= totalDurationSec) {
        return;
      }
      const target = targetConcurrencyAt(config.pattern, elapsedSec());
      while (activeWorkers < target) {
        spawnWorker();
      }
    }, CONCURRENCY_TICK_MS);

    const metricsTimer = setInterval(() => {
      const batch = sinceLastSnapshot;
      sinceLastSnapshot = [];
      this.stressRunRepository.insertResultsBatch(runId, batch, new Date().toISOString());
      const snapshot = computeSnapshot(batch, METRICS_TICK_MS / 1000, elapsedSec(), activeWorkers);
      this.stressRunRepository.addMetricSnapshot(runId, snapshot, new Date().toISOString());
      for (const subscriber of handle.subscribers) {
        subscriber({ type: "snapshot", snapshot });
      }
    }, METRICS_TICK_MS);

    // Kick off the first wave immediately rather than waiting for the first tick.
    const initialTarget = targetConcurrencyAt(config.pattern, 0);
    for (let i = 0; i < initialTarget; i++) {
      spawnWorker();
    }

    while ((activeWorkers > 0 || elapsedSec() < totalDurationSec) && !handle.stopped) {
      await new Promise((resolve) => setTimeout(resolve, CONCURRENCY_TICK_MS));
      if (elapsedSec() >= totalDurationSec && activeWorkers === 0) {
        break;
      }
    }
    handle.stopped = true;
    await Promise.allSettled([...workerPromises]);

    clearInterval(concurrencyTimer);
    clearInterval(metricsTimer);

    if (sinceLastSnapshot.length > 0) {
      this.stressRunRepository.insertResultsBatch(runId, sinceLastSnapshot, new Date().toISOString());
    }

    const allResults = this.stressRunRepository.listResults(runId);
    const timings = allResults.filter((r) => r.timingMs !== null).map((r) => r.timingMs as number);
    const errorCount = allResults.filter((r) => !r.ok || (r.statusCode !== null && r.statusCode >= 400)).length;
    const { p50, p95, p99 } = computePercentiles(timings);
    const totalCount = allResults.length;
    const errorRatePercent = totalCount > 0 ? (errorCount / totalCount) * 100 : 0;
    const alertTriggered =
      (config.alertRules.maxErrorRatePercent !== null && errorRatePercent > config.alertRules.maxErrorRatePercent) ||
      (config.alertRules.maxP99LatencyMs !== null && p99 !== null && p99 > config.alertRules.maxP99LatencyMs);

    const status: RunHandle["status"] = handle.status === "failed" ? "failed" : elapsedSec() < totalDurationSec ? "stopped" : "completed";
    handle.status = status;
    const finishedAt = new Date().toISOString();

    this.stressRunRepository.finishRun(runId, {
      status,
      finishedAt,
      totalCount,
      errorCount,
      rpsAvg: totalDurationSec > 0 ? totalCount / totalDurationSec : 0,
      p50Ms: p50,
      p95Ms: p95,
      p99Ms: p99,
      maxConcurrencyReached,
      alertTriggered
    });

    const summary = await this.getRun(projectSlug, runId).then((detail) => {
      const { metrics: _metrics, ...rest } = detail;
      return rest;
    });
    for (const subscriber of handle.subscribers) {
      subscriber({ type: "finished", summary });
    }
    this.handles.delete(runId);
  }
}
