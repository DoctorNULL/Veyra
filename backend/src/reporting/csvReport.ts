import type { TestRunDetail } from "../models/testRun.model.js";
import type { StressResultRow, StressRunSummary } from "../models/stressTest.model.js";
import { csvRow } from "./csv.js";

export function buildTestRunCsv(run: TestRunDetail): string {
  const header = "testCaseName,requestId,passed,statusCode,timingMs,errorMessage,assertionsPassed,assertionsTotal";
  const rows = run.results.map((r) =>
    csvRow([
      r.testCaseName,
      r.requestId,
      r.passed,
      r.statusCode,
      r.timingMs,
      r.errorMessage,
      r.assertions.filter((a) => a.passed).length,
      r.assertions.length
    ])
  );
  return [header, ...rows].join("\n");
}

export function buildStressRunCsv(_summary: StressRunSummary, results: StressResultRow[]): string {
  const header = "sequence,ok,statusCode,timingMs,errorType,errorMessage";
  const rows = results.map((r) => csvRow([r.sequence, r.ok, r.statusCode, r.timingMs, r.errorType, r.errorMessage]));
  return [header, ...rows].join("\n");
}
