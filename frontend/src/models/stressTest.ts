/** Mirrors the backend stress test model (backend/src/models/stressTest.model.ts). */

export type StressPatternType = "constant" | "ramp" | "spike";

export type StressPattern =
  | { type: "constant"; concurrency: number; durationSec: number }
  | { type: "ramp"; startConcurrency: number; endConcurrency: number; rampSec: number; holdSec: number }
  | {
      type: "spike";
      baseConcurrency: number;
      spikeConcurrency: number;
      spikeAtSec: number;
      spikeDurationSec: number;
      totalDurationSec: number;
    };

export const STRESS_PATTERN_LABELS: Record<StressPatternType, string> = {
  constant: "Constant",
  ramp: "Ramp",
  spike: "Spike"
};

export interface StressAlertRules {
  maxErrorRatePercent: number | null;
  maxP99LatencyMs: number | null;
}

export interface StressConfig {
  id: string;
  requestId: string;
  name: string;
  pattern: StressPattern;
  alertRules: StressAlertRules;
  createdAt: string;
  updatedAt: string;
}

export type StressConfigDraft = Omit<StressConfig, "id" | "createdAt" | "updatedAt">;

export type StressRunStatus = "running" | "completed" | "stopped" | "failed";

export interface StressMetricsSnapshot {
  elapsedSec: number;
  activeConcurrency: number;
  requestCount: number;
  rps: number;
  p50Ms: number | null;
  p95Ms: number | null;
  p99Ms: number | null;
  errorRatePercent: number;
  errorCount?: number;
  errorRps?: number;
}

export type StressErrorCategory = "4xx" | "5xx" | "network" | "timeout" | "other";

export interface StressErrorGroup {
  category: StressErrorCategory;
  statusCode: number | null;
  errorType: string | null;
  errorMessage: string;
  count: number;
  percentageOfErrors: number;
  firstSeenSec: number | null;
  lastSeenSec: number | null;
}

export interface StressErrorAnalysis {
  totalRequests: number;
  totalErrors: number;
  errorRatePercent: number;
  clientErrorCount: number; // 4xx
  serverErrorCount: number; // 5xx
  networkErrorCount: number; // Network failures (connection refused, TLS, DNS)
  timeoutErrorCount: number; // Timeouts
  firstErrorElapsedSec: number | null;
  peakErrorElapsedSec: number | null;
  breakingPointConcurrency: number | null;
  breakingPointRps: number | null;
  errorGroups: StressErrorGroup[];
}

export interface StressResultRow {
  sequence: number;
  ok: boolean;
  statusCode: number | null;
  timingMs: number | null;
  errorType: string | null;
  errorMessage: string | null;
}

export interface StressRunSummary {
  id: string;
  projectSlug: string;
  stressConfigId: string;
  stressConfigName: string;
  requestId: string;
  pattern: StressPattern;
  status: StressRunStatus;
  startedAt: string;
  finishedAt: string | null;
  totalCount: number;
  errorCount: number;
  rpsAvg: number | null;
  p50Ms: number | null;
  p95Ms: number | null;
  p99Ms: number | null;
  maxConcurrencyReached: number;
  alertTriggered: boolean;
}

export interface StressRunDetail extends StressRunSummary {
  metrics: StressMetricsSnapshot[];
}

/** Chronological (oldest-first) run history for one stress config, plus a computed regression flag. */
export interface StressTrendResult {
  runs: StressRunSummary[];
  p99Degraded: boolean;
}

export type StressRunEvent =
  | { type: "snapshot"; snapshot: StressMetricsSnapshot }
  | { type: "finished"; summary: StressRunSummary }
  | { type: "error"; message: string };

export function emptyStressConfig(requestId: string): StressConfigDraft {
  return {
    requestId,
    name: "",
    pattern: { type: "constant", concurrency: 5, durationSec: 30 },
    alertRules: { maxErrorRatePercent: null, maxP99LatencyMs: null }
  };
}

/** A "soak" test is presented as a UI preset — a `constant` pattern held for a long duration. */
export function soakPreset(): StressPattern {
  return { type: "constant", concurrency: 5, durationSec: 300 };
}
