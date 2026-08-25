import type {
  StressErrorAnalysis,
  StressErrorCategory,
  StressErrorGroup,
  StressMetricsSnapshot,
  StressResultRow
} from "../models/stressTest";

export function classifyStressError(row: StressResultRow): StressErrorCategory {
  if (row.statusCode !== null) {
    if (row.statusCode >= 400 && row.statusCode < 500) {
      return "4xx";
    }
    if (row.statusCode >= 500 && row.statusCode < 600) {
      return "5xx";
    }
  }
  const errorType = (row.errorType || "").toLowerCase();
  const errorMessage = (row.errorMessage || "").toLowerCase();
  if (
    errorType.includes("timeout") ||
    errorMessage.includes("timeout") ||
    errorMessage.includes("timed out") ||
    errorMessage.includes("etimedout")
  ) {
    return "timeout";
  }
  if (
    errorType.includes("network") ||
    errorType.includes("connection") ||
    errorMessage.includes("econnrefused") ||
    errorMessage.includes("econnreset") ||
    errorMessage.includes("enotfound") ||
    errorMessage.includes("tls") ||
    errorMessage.includes("certificate") ||
    errorMessage.includes("socket")
  ) {
    return "network";
  }
  return "other";
}

export function computeStressErrorAnalysis(
  results: StressResultRow[],
  snapshots: StressMetricsSnapshot[] = []
): StressErrorAnalysis {
  const totalRequests = results.length;
  const errorRows = results.filter((r) => !r.ok || (r.statusCode !== null && r.statusCode >= 400));
  const totalErrors = errorRows.length;
  const errorRatePercent = totalRequests > 0 ? (totalErrors / totalRequests) * 100 : 0;

  let clientErrorCount = 0;
  let serverErrorCount = 0;
  let networkErrorCount = 0;
  let timeoutErrorCount = 0;

  const groupMap = new Map<
    string,
    {
      category: StressErrorCategory;
      statusCode: number | null;
      errorType: string | null;
      errorMessage: string;
      count: number;
    }
  >();

  for (const row of errorRows) {
    const category = classifyStressError(row);
    if (category === "4xx") clientErrorCount++;
    else if (category === "5xx") serverErrorCount++;
    else if (category === "timeout") timeoutErrorCount++;
    else if (category === "network") networkErrorCount++;

    const displayMessage =
      row.errorMessage || (row.statusCode ? `HTTP ${row.statusCode}` : row.errorType || "Unknown Error");
    const groupKey = `${row.statusCode ?? "null"}:${row.errorType ?? "null"}:${displayMessage}`;

    const existing = groupMap.get(groupKey);
    if (existing) {
      existing.count++;
    } else {
      groupMap.set(groupKey, {
        category,
        statusCode: row.statusCode,
        errorType: row.errorType,
        errorMessage: displayMessage,
        count: 1
      });
    }
  }

  const errorGroups: StressErrorGroup[] = Array.from(groupMap.values())
    .map((g) => ({
      category: g.category,
      statusCode: g.statusCode,
      errorType: g.errorType,
      errorMessage: g.errorMessage,
      count: g.count,
      percentageOfErrors: totalErrors > 0 ? (g.count / totalErrors) * 100 : 0,
      firstSeenSec: null,
      lastSeenSec: null
    }))
    .sort((a, b) => b.count - a.count);

  let firstErrorElapsedSec: number | null = null;
  let peakErrorElapsedSec: number | null = null;
  let peakErrorRate = -1;
  let breakingPointConcurrency: number | null = null;
  let breakingPointRps: number | null = null;

  for (const s of snapshots) {
    const errCount = s.errorCount ?? ((s.errorRatePercent / 100) * s.requestCount);
    if (errCount > 0 && firstErrorElapsedSec === null) {
      firstErrorElapsedSec = s.elapsedSec;
      breakingPointConcurrency = s.activeConcurrency;
      breakingPointRps = s.rps;
    }
    if (s.errorRatePercent > peakErrorRate && errCount > 0) {
      peakErrorRate = s.errorRatePercent;
      peakErrorElapsedSec = s.elapsedSec;
    }
  }

  return {
    totalRequests,
    totalErrors,
    errorRatePercent,
    clientErrorCount,
    serverErrorCount,
    networkErrorCount,
    timeoutErrorCount,
    firstErrorElapsedSec,
    peakErrorElapsedSec,
    breakingPointConcurrency,
    breakingPointRps,
    errorGroups
  };
}
