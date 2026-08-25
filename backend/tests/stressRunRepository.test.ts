import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "../src/repositories/database.js";
import { StressRunRepository } from "../src/repositories/stressRun.repository.js";
import type { StressPattern } from "../src/models/stressTest.model.js";

let db: ReturnType<typeof openDatabase>;
let repository: StressRunRepository;

const pattern: StressPattern = { type: "constant", concurrency: 5, durationSec: 10 };

beforeEach(() => {
  db = openDatabase(":memory:");
  repository = new StressRunRepository(db);
});

afterEach(() => {
  db.close();
});

describe("StressRunRepository", () => {
  it("creates a run, batches in results and a metric snapshot, then finishes it", () => {
    repository.createRun({
      id: "run-1",
      projectSlug: "demo",
      stressConfigId: "cfg-1",
      stressConfigName: "Load test",
      requestId: "req-1",
      pattern,
      startedAt: "2026-01-01T00:00:00.000Z"
    });

    repository.insertResultsBatch(
      "run-1",
      [
        { sequence: 1, ok: true, statusCode: 200, timingMs: 10, errorType: null, errorMessage: null },
        { sequence: 2, ok: false, statusCode: null, timingMs: null, errorType: "timeout", errorMessage: "Request timed out" }
      ],
      "2026-01-01T00:00:01.000Z"
    );

    repository.addMetricSnapshot(
      "run-1",
      { elapsedSec: 1, activeConcurrency: 5, requestCount: 2, rps: 2, p50Ms: 10, p95Ms: 10, p99Ms: 10, errorRatePercent: 50 },
      "2026-01-01T00:00:01.000Z"
    );

    repository.finishRun("run-1", {
      status: "completed",
      finishedAt: "2026-01-01T00:00:10.000Z",
      totalCount: 2,
      errorCount: 1,
      rpsAvg: 0.2,
      p50Ms: 10,
      p95Ms: 10,
      p99Ms: 10,
      maxConcurrencyReached: 5,
      alertTriggered: false
    });

    const run = repository.getRun("run-1");
    expect(run).not.toBeNull();
    expect(run!.status).toBe("completed");
    expect(run!.totalCount).toBe(2);
    expect(run!.errorCount).toBe(1);
    expect(run!.pattern).toEqual(pattern);
    expect(run!.metrics).toHaveLength(1);

    const results = repository.listResults("run-1");
    expect(results).toHaveLength(2);
    expect(results[1].errorType).toBe("timeout");
  });

  it("returns null for a run that does not exist", () => {
    expect(repository.getRun("missing")).toBeNull();
  });

  it("lists runs for a project, most recent first", () => {
    repository.createRun({
      id: "run-1",
      projectSlug: "demo",
      stressConfigId: "cfg-1",
      stressConfigName: "A",
      requestId: "req-1",
      pattern,
      startedAt: "2026-01-01T00:00:00.000Z"
    });
    repository.createRun({
      id: "run-2",
      projectSlug: "demo",
      stressConfigId: "cfg-1",
      stressConfigName: "A",
      requestId: "req-1",
      pattern,
      startedAt: "2026-01-02T00:00:00.000Z"
    });
    repository.createRun({
      id: "run-3",
      projectSlug: "other",
      stressConfigId: "cfg-1",
      stressConfigName: "A",
      requestId: "req-1",
      pattern,
      startedAt: "2026-01-03T00:00:00.000Z"
    });

    expect(repository.listRuns("demo", 10).map((r) => r.id)).toEqual(["run-2", "run-1"]);
  });

  it("lists a config's most recent runs in chronological (oldest-first) order, excluding runs still in progress", () => {
    for (const [id, day, status] of [
      ["run-1", "01", "completed"],
      ["run-2", "02", "running"],
      ["run-3", "03", "completed"],
      ["run-4", "04", "stopped"]
    ] as const) {
      repository.createRun({
        id,
        projectSlug: "demo",
        stressConfigId: "cfg-1",
        stressConfigName: "A",
        requestId: "req-1",
        pattern,
        startedAt: `2026-01-${day}T00:00:00.000Z`
      });
      if (status !== "running") {
        repository.finishRun(id, {
          status,
          finishedAt: `2026-01-${day}T00:01:00.000Z`,
          totalCount: 1,
          errorCount: 0,
          rpsAvg: 1,
          p50Ms: 1,
          p95Ms: 1,
          p99Ms: 1,
          maxConcurrencyReached: 1,
          alertTriggered: false
        });
      }
    }

    const trend = repository.listRunsForConfig("cfg-1", 10);
    expect(trend.map((r) => r.id)).toEqual(["run-1", "run-3", "run-4"]);
  });

  it("purges all runs, results, and metrics for a project on delete", () => {
    repository.createRun({
      id: "run-1",
      projectSlug: "demo",
      stressConfigId: "cfg-1",
      stressConfigName: "A",
      requestId: "req-1",
      pattern,
      startedAt: "2026-01-01T00:00:00.000Z"
    });
    repository.insertResultsBatch(
      "run-1",
      [{ sequence: 1, ok: true, statusCode: 200, timingMs: 5, errorType: null, errorMessage: null }],
      "2026-01-01T00:00:01.000Z"
    );

    repository.purgeForProject("demo");

    expect(repository.getRun("run-1")).toBeNull();
    expect(repository.listResults("run-1")).toEqual([]);
  });
});
