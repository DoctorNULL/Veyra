import type { z } from "zod";
import type {
  createStressConfigSchema,
  runStressTestSchema,
  stressAlertRulesSchema,
  stressConfigSchema,
  stressPatternSchema,
  updateStressConfigSchema
} from "../schemas/stressTest.schema.js";

export type StressPattern = z.infer<typeof stressPatternSchema>;
export type StressAlertRules = z.infer<typeof stressAlertRulesSchema>;
export type StressConfig = z.infer<typeof stressConfigSchema>;
export type CreateStressConfigInput = z.infer<typeof createStressConfigSchema>;
export type UpdateStressConfigInput = z.infer<typeof updateStressConfigSchema>;
export type RunStressTestInput = z.infer<typeof runStressTestSchema>;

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
  /** Whether TLS certificates were verified for this run's requests (Phase 12) — resolved once at
   *  run start, so it's constant for the whole run. `null` for runs persisted before this field existed. */
  tlsVerified: boolean | null;
}

export interface StressRunDetail extends StressRunSummary {
  metrics: StressMetricsSnapshot[];
}

/** Chronological (oldest-first) run history for one stress config, plus a computed regression flag. */
export interface StressTrendResult {
  runs: StressRunSummary[];
  /** True when the most recent run's p99 latency is >10% worse than the run before it. */
  p99Degraded: boolean;
}
