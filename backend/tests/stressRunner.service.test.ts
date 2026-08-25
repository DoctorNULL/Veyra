import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AuthenticationService } from "../src/authentication/authentication.service.js";
import { CookieService } from "../src/cookies/cookie.service.js";
import { openDatabase } from "../src/repositories/database.js";
import { ProjectRepository } from "../src/repositories/project.repository.js";
import { StressRunRepository } from "../src/repositories/stressRun.repository.js";
import { HttpExecutorService } from "../src/services/httpExecutor.service.js";
import { ProjectService } from "../src/services/project.service.js";
import { RequestService } from "../src/services/request.service.js";
import { StressConfigService } from "../src/services/stressConfig.service.js";
import { VariableService } from "../src/services/variable.service.js";
import { StressRunnerService } from "../src/stress/stressRunner.service.js";
import { NotFoundError } from "../src/utils/errors.js";
import { makeTempProjectsDir, removeTempDir } from "./helpers/tempDir.js";
import { mockAssertionServerHandler } from "./helpers/mockAssertionServer.js";
import { TestServer } from "./helpers/testServer.js";
import type { StressRunSummary } from "../src/models/stressTest.model.js";

let projectsDir: string;
let repository: ProjectRepository;
let projectService: ProjectService;
let requestService: RequestService;
let stressConfigService: StressConfigService;
let runner: StressRunnerService;
let db: ReturnType<typeof openDatabase>;
let target: TestServer;

beforeEach(async () => {
  projectsDir = await makeTempProjectsDir();
  db = openDatabase(":memory:");
  target = await TestServer.start(mockAssertionServerHandler);

  repository = new ProjectRepository(projectsDir);
  projectService = new ProjectService(repository);
  requestService = new RequestService(repository);
  stressConfigService = new StressConfigService(repository);

  const variableService = new VariableService(repository);
  const cookieService = new CookieService(repository);
  const httpExecutorService = new HttpExecutorService();
  const authenticationService = new AuthenticationService(repository, httpExecutorService, variableService, cookieService);
  const stressRunRepository = new StressRunRepository(db);
  runner = new StressRunnerService(repository, authenticationService, httpExecutorService, stressRunRepository);

  await projectService.create({ name: "Demo" });
});

afterEach(async () => {
  await removeTempDir(projectsDir);
  await target.close();
  db.close();
});

async function waitForTerminal(runId: string, timeoutMs = 8000): Promise<StressRunSummary> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const run = await runner.getRun("demo", runId);
    if (run.status !== "running") {
      return run;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Run ${runId} did not reach a terminal state within ${timeoutMs}ms`);
}

describe("StressRunnerService.startRun", () => {
  it("runs a short constant-pattern load and persists results", async () => {
    const request = await requestService.create("demo", { name: "OK", method: "GET", baseUrl: target.url, route: "/ok" } as never);
    const config = await stressConfigService.create("demo", {
      requestId: request.id,
      name: "Quick load",
      pattern: { type: "constant", concurrency: 3, durationSec: 1 }
    });

    const { runId } = await runner.startRun("demo", config.id);
    const summary = await waitForTerminal(runId);

    expect(summary.status).toBe("completed");
    expect(summary.totalCount).toBeGreaterThan(0);
    expect(summary.errorCount).toBe(0);
    expect(summary.maxConcurrencyReached).toBeGreaterThan(0);
    expect(summary.maxConcurrencyReached).toBeLessThanOrEqual(3);

    const detail = await runner.getRun("demo", runId);
    expect(detail.metrics.length).toBeGreaterThan(0);

    const results = await runner.getResults("demo", runId);
    expect(results.length).toBe(summary.totalCount);
  });

  it("counts non-2xx responses as errors", async () => {
    const request = await requestService.create("demo", {
      name: "NotFound",
      method: "GET",
      baseUrl: target.url,
      route: "/not-found"
    } as never);
    const config = await stressConfigService.create("demo", {
      requestId: request.id,
      name: "Errors",
      pattern: { type: "constant", concurrency: 2, durationSec: 1 }
    });

    const { runId } = await runner.startRun("demo", config.id);
    const summary = await waitForTerminal(runId);

    expect(summary.totalCount).toBeGreaterThan(0);
    expect(summary.errorCount).toBe(summary.totalCount);
  });

  it("stops a run early when stopRun is called", async () => {
    const request = await requestService.create("demo", { name: "OK", method: "GET", baseUrl: target.url, route: "/ok" } as never);
    const config = await stressConfigService.create("demo", {
      requestId: request.id,
      name: "Long load",
      pattern: { type: "constant", concurrency: 2, durationSec: 10 }
    });

    const { runId } = await runner.startRun("demo", config.id);
    await new Promise((resolve) => setTimeout(resolve, 300));
    const stopped = runner.stopRun("demo", runId);
    expect(stopped).toBe(true);

    const summary = await waitForTerminal(runId);
    expect(summary.status).toBe("stopped");
    expect(summary.totalCount).toBeGreaterThan(0);
  });

  it("flags an alert-triggering run", async () => {
    const request = await requestService.create("demo", {
      name: "NotFound",
      method: "GET",
      baseUrl: target.url,
      route: "/not-found"
    } as never);
    const config = await stressConfigService.create("demo", {
      requestId: request.id,
      name: "Errors",
      pattern: { type: "constant", concurrency: 1, durationSec: 1 },
      alertRules: { maxErrorRatePercent: 10, maxP99LatencyMs: null }
    });

    const { runId } = await runner.startRun("demo", config.id);
    const summary = await waitForTerminal(runId);

    expect(summary.alertTriggered).toBe(true);
  });

  it("fails for a stress config id that does not exist", async () => {
    await expect(runner.startRun("demo", "00000000-0000-4000-8000-000000000000")).rejects.toThrow(NotFoundError);
  });

  it("fails to stop a run that does not exist", () => {
    expect(() => runner.stopRun("demo", "00000000-0000-4000-8000-000000000000")).toThrow(NotFoundError);
  });
});
