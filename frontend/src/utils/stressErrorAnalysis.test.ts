import { describe, expect, it } from "vitest";
import { classifyStressError, computeStressErrorAnalysis } from "./stressErrorAnalysis";
import type { StressMetricsSnapshot, StressResultRow } from "../models/stressTest";

describe("classifyStressError", () => {
  it("classifies 4xx and 5xx status codes", () => {
    expect(classifyStressError({ sequence: 1, ok: false, statusCode: 404, timingMs: 10, errorType: null, errorMessage: "Not found" })).toBe("4xx");
    expect(classifyStressError({ sequence: 2, ok: false, statusCode: 502, timingMs: 20, errorType: null, errorMessage: "Bad Gateway" })).toBe("5xx");
  });

  it("classifies timeouts and network errors", () => {
    expect(classifyStressError({ sequence: 3, ok: false, statusCode: null, timingMs: 5000, errorType: "timeout", errorMessage: "Operation timed out" })).toBe("timeout");
    expect(classifyStressError({ sequence: 4, ok: false, statusCode: null, timingMs: 1, errorType: "network", errorMessage: "connect ECONNREFUSED 127.0.0.1:3000" })).toBe("network");
  });
});

describe("computeStressErrorAnalysis", () => {
  it("computes comprehensive error statistics, breaking point, and groups", () => {
    const results: StressResultRow[] = [
      { sequence: 1, ok: true, statusCode: 200, timingMs: 15, errorType: null, errorMessage: null },
      { sequence: 2, ok: false, statusCode: 429, timingMs: 25, errorType: null, errorMessage: "Too Many Requests" },
      { sequence: 3, ok: false, statusCode: 500, timingMs: 50, errorType: null, errorMessage: "Internal Server Error" },
      { sequence: 4, ok: false, statusCode: 500, timingMs: 60, errorType: null, errorMessage: "Internal Server Error" }
    ];

    const snapshots: StressMetricsSnapshot[] = [
      { elapsedSec: 1, activeConcurrency: 10, requestCount: 2, rps: 2, p50Ms: 15, p95Ms: 25, p99Ms: 25, errorRatePercent: 0, errorCount: 0 },
      { elapsedSec: 2, activeConcurrency: 30, requestCount: 2, rps: 2, p50Ms: 50, p95Ms: 60, p99Ms: 60, errorRatePercent: 100, errorCount: 2 }
    ];

    const analysis = computeStressErrorAnalysis(results, snapshots);

    expect(analysis.totalRequests).toBe(4);
    expect(analysis.totalErrors).toBe(3);
    expect(analysis.clientErrorCount).toBe(1); // 429
    expect(analysis.serverErrorCount).toBe(2); // 500
    expect(analysis.firstErrorElapsedSec).toBe(2);
    expect(analysis.breakingPointConcurrency).toBe(30);

    expect(analysis.errorGroups.length).toBe(2);
    expect(analysis.errorGroups[0].errorMessage).toBe("Internal Server Error");
    expect(analysis.errorGroups[0].count).toBe(2);
    expect(analysis.errorGroups[0].percentageOfErrors).toBeCloseTo(66.66, 1);
  });
});
