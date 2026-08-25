import { describe, expect, it } from "vitest";
import { classifyStressError, computePercentiles, computeSnapshot, computeStressErrorAnalysis, detectP99Regression } from "../src/stress/metrics.js";
import type { StressResultRow, StressRunSummary } from "../src/models/stressTest.model.js";

describe("computePercentiles", () => {
  it("returns nulls for an empty dataset", () => {
    expect(computePercentiles([])).toEqual({ p50: null, p95: null, p99: null });
  });

  it("computes p50/p95/p99 over a sorted dataset", () => {
    const timings = Array.from({ length: 100 }, (_, i) => i + 1); // 1..100
    const { p50, p95, p99 } = computePercentiles(timings);
    expect(p50).toBe(51);
    expect(p95).toBe(96);
    expect(p99).toBe(100);
  });

  it("handles a single value", () => {
    expect(computePercentiles([42])).toEqual({ p50: 42, p95: 42, p99: 42 });
  });
});

function row(overrides: Partial<StressResultRow> = {}): StressResultRow {
  return { sequence: 1, ok: true, statusCode: 200, timingMs: 10, errorType: null, errorMessage: null, ...overrides };
}

describe("computeSnapshot", () => {
  it("computes rps from the window and result count", () => {
    const results = [row(), row(), row()];
    const snapshot = computeSnapshot(results, 1, 3, 5);
    expect(snapshot.requestCount).toBe(3);
    expect(snapshot.rps).toBe(3);
    expect(snapshot.activeConcurrency).toBe(5);
    expect(snapshot.elapsedSec).toBe(3);
  });

  it("counts non-ok and 4xx/5xx results as errors", () => {
    const results = [
      row({ ok: true, statusCode: 200 }),
      row({ ok: false, statusCode: null }),
      row({ ok: true, statusCode: 500 })
    ];
    const snapshot = computeSnapshot(results, 1, 1, 1);
    expect(snapshot.errorRatePercent).toBeCloseTo((2 / 3) * 100);
  });

  it("returns a zero error rate and null percentiles for an empty window", () => {
    const snapshot = computeSnapshot([], 1, 1, 0);
    expect(snapshot.errorRatePercent).toBe(0);
    expect(snapshot.requestCount).toBe(0);
    expect(snapshot.p50Ms).toBeNull();
  });
});

function summary(overrides: Partial<StressRunSummary> = {}): StressRunSummary {
  return {
    id: "run",
    projectSlug: "demo",
    stressConfigId: "cfg",
    stressConfigName: "Load test",
    requestId: "req",
    pattern: { type: "constant", concurrency: 1, durationSec: 1 },
    status: "completed",
    startedAt: "2026-01-01T00:00:00.000Z",
    finishedAt: "2026-01-01T00:00:10.000Z",
    totalCount: 10,
    errorCount: 0,
    rpsAvg: 1,
    p50Ms: 10,
    p95Ms: 20,
    p99Ms: 100,
    maxConcurrencyReached: 1,
    alertTriggered: false,
    ...overrides
  };
}

describe("detectP99Regression", () => {
  it("returns false with fewer than two runs", () => {
    expect(detectP99Regression([])).toBe(false);
    expect(detectP99Regression([summary()])).toBe(false);
  });

  it("returns false when p99 improves or stays within the threshold", () => {
    const runs = [summary({ p99Ms: 100 }), summary({ p99Ms: 105 })];
    expect(detectP99Regression(runs)).toBe(false);
  });

  it("returns true when the latest run's p99 regresses by more than the threshold", () => {
    const runs = [summary({ p99Ms: 100 }), summary({ p99Ms: 130 })];
    expect(detectP99Regression(runs)).toBe(true);
  });

  it("ignores runs with a null p99 when picking the last two comparable runs", () => {
    const runs = [summary({ p99Ms: 100 }), summary({ p99Ms: null }), summary({ p99Ms: 130 })];
    expect(detectP99Regression(runs)).toBe(true);
  });
});

describe("classifyStressError and computeStressErrorAnalysis", () => {
  it("classifies 4xx, 5xx, timeouts, and network errors accurately", () => {
    const results: StressResultRow[] = [
      row({ sequence: 1, ok: true, statusCode: 200 }),
      row({ sequence: 2, ok: false, statusCode: 404, errorMessage: "Not Found" }),
      row({ sequence: 3, ok: false, statusCode: 400, errorMessage: "Bad Request" }),
      row({ sequence: 4, ok: false, statusCode: 500, errorMessage: "Internal Server Error" }),
      row({ sequence: 5, ok: false, statusCode: 504, errorMessage: "Gateway Timeout" }),
      row({ sequence: 6, ok: false, statusCode: null, errorType: "timeout", errorMessage: "Request timed out" }),
      row({ sequence: 7, ok: false, statusCode: null, errorType: "network", errorMessage: "ECONNREFUSED 127.0.0.1:8080" })
    ];

    const snapshots = [
      { elapsedSec: 1, activeConcurrency: 5, requestCount: 2, rps: 2, p50Ms: 10, p95Ms: 12, p99Ms: 12, errorRatePercent: 0, errorCount: 0 },
      { elapsedSec: 2, activeConcurrency: 15, requestCount: 3, rps: 3, p50Ms: 25, p95Ms: 50, p99Ms: 50, errorRatePercent: 66.6, errorCount: 2 },
      { elapsedSec: 3, activeConcurrency: 25, requestCount: 2, rps: 2, p50Ms: 90, p95Ms: 100, p99Ms: 100, errorRatePercent: 100, errorCount: 2 }
    ];

    const analysis = computeStressErrorAnalysis(results, snapshots);

    expect(analysis.totalRequests).toBe(7);
    expect(analysis.totalErrors).toBe(6);
    expect(analysis.clientErrorCount).toBe(2); // 404, 400
    expect(analysis.serverErrorCount).toBe(2); // 500, 504
    expect(analysis.timeoutErrorCount).toBe(1); // timed out
    expect(analysis.networkErrorCount).toBe(1); // ECONNREFUSED

    expect(analysis.firstErrorElapsedSec).toBe(2);
    expect(analysis.breakingPointConcurrency).toBe(15);
    expect(analysis.peakErrorElapsedSec).toBe(3);

    expect(analysis.errorGroups.length).toBeGreaterThanOrEqual(4);
    expect(analysis.errorGroups[0].count).toBeGreaterThanOrEqual(1);
  });
});

