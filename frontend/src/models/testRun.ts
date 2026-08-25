/** Mirrors the backend test run model (backend/src/models/testRun.model.ts). */
import type { AssertionType, MutationType } from "./testCase";

export interface AssertionOutcome {
  assertionId: string;
  type: AssertionType;
  passed: boolean;
  message?: string;
  actual?: string;
}

export interface TestRunSummary {
  id: string;
  projectSlug: string;
  startedAt: string;
  finishedAt: string | null;
  totalCount: number;
  passedCount: number;
  failedCount: number;
}

export interface TestRunResult {
  id: string;
  runId: string;
  testCaseId: string;
  requestId: string;
  testCaseName: string;
  mutationType?: MutationType;
  passed: boolean;
  statusCode: number | null;
  timingMs: number | null;
  errorMessage: string | null;
  assertions: AssertionOutcome[];
  tlsVerified?: boolean | null;
  createdAt: string;
}

export interface MutationBreakdownItem {
  category: "baseline" | "removed_fields" | "added_fields" | "overflow_payload" | "type_mutation" | "other";
  label: string;
  total: number;
  passed: number;
  failed: number;
  crashed5xx: number;
  avgLatencyMs: number;
}

export interface AnalysisInsight {
  id: string;
  severity: "critical" | "warning" | "info" | "success";
  title: string;
  description: string;
  recommendation: string;
  affectedCount?: number;
}

export interface TestRunAnalysis {
  resilienceGrade: "A+" | "A" | "B" | "C" | "D" | "F";
  resilienceScore: number;
  summaryText: string;
  totalCases: number;
  passedCases: number;
  failedCases: number;
  crashed5xxCases: number;
  statusDistribution: {
    success2xx: number;
    redirect3xx: number;
    clientError4xx: number;
    serverError5xx: number;
    networkErrors: number;
  };
  latency: {
    minMs: number;
    avgMs: number;
    medianMs: number;
    p90Ms: number;
    p95Ms: number;
    maxMs: number;
  };
  mutationBreakdown: MutationBreakdownItem[];
  insights: AnalysisInsight[];
}

export interface TestRunDetail extends TestRunSummary {
  results: TestRunResult[];
  analysis?: TestRunAnalysis;
}
