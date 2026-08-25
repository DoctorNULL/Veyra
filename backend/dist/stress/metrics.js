/** Sort-based percentiles — trivial at this app's local-dev-tool result volumes. */
export function computePercentiles(timingsMs) {
    if (timingsMs.length === 0) {
        return { p50: null, p95: null, p99: null };
    }
    const sorted = [...timingsMs].sort((a, b) => a - b);
    return {
        p50: percentileOf(sorted, 0.5),
        p95: percentileOf(sorted, 0.95),
        p99: percentileOf(sorted, 0.99)
    };
}
function percentileOf(sorted, p) {
    const index = Math.min(sorted.length - 1, Math.floor(p * sorted.length));
    return sorted[index];
}
/** One live snapshot from the results dispatched since the previous snapshot. */
export function computeSnapshot(resultsSinceLast, windowSec, elapsedSec, activeConcurrency) {
    const timings = resultsSinceLast.filter((r) => r.timingMs !== null).map((r) => r.timingMs);
    const errorCount = resultsSinceLast.filter((r) => !r.ok || (r.statusCode !== null && r.statusCode >= 400)).length;
    const { p50, p95, p99 } = computePercentiles(timings);
    return {
        elapsedSec,
        activeConcurrency,
        requestCount: resultsSinceLast.length,
        rps: windowSec > 0 ? resultsSinceLast.length / windowSec : 0,
        p50Ms: p50,
        p95Ms: p95,
        p99Ms: p99,
        errorRatePercent: resultsSinceLast.length > 0 ? (errorCount / resultsSinceLast.length) * 100 : 0,
        errorCount,
        errorRps: windowSec > 0 ? errorCount / windowSec : 0
    };
}
/** Classifies a stress result row into an error category */
export function classifyStressError(row) {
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
    if (errorType.includes("timeout") ||
        errorMessage.includes("timeout") ||
        errorMessage.includes("timed out") ||
        errorMessage.includes("etimedout")) {
        return "timeout";
    }
    if (errorType.includes("network") ||
        errorType.includes("connection") ||
        errorMessage.includes("econnrefused") ||
        errorMessage.includes("econnreset") ||
        errorMessage.includes("enotfound") ||
        errorMessage.includes("tls") ||
        errorMessage.includes("certificate") ||
        errorMessage.includes("socket")) {
        return "network";
    }
    return "other";
}
/** Computes comprehensive error diagnostics and group distributions from stress results */
export function computeStressErrorAnalysis(results, snapshots = []) {
    const totalRequests = results.length;
    const errorRows = results.filter((r) => !r.ok || (r.statusCode !== null && r.statusCode >= 400));
    const totalErrors = errorRows.length;
    const errorRatePercent = totalRequests > 0 ? (totalErrors / totalRequests) * 100 : 0;
    let clientErrorCount = 0;
    let serverErrorCount = 0;
    let networkErrorCount = 0;
    let timeoutErrorCount = 0;
    // Group by signature (statusCode + errorType + normalized errorMessage)
    const groupMap = new Map();
    for (const row of errorRows) {
        const category = classifyStressError(row);
        if (category === "4xx")
            clientErrorCount++;
        else if (category === "5xx")
            serverErrorCount++;
        else if (category === "timeout")
            timeoutErrorCount++;
        else if (category === "network")
            networkErrorCount++;
        const displayMessage = row.errorMessage || (row.statusCode ? `HTTP ${row.statusCode}` : row.errorType || "Unknown Error");
        const groupKey = `${row.statusCode ?? "null"}:${row.errorType ?? "null"}:${displayMessage}`;
        const existing = groupMap.get(groupKey);
        if (existing) {
            existing.count++;
        }
        else {
            groupMap.set(groupKey, {
                category,
                statusCode: row.statusCode,
                errorType: row.errorType,
                errorMessage: displayMessage,
                count: 1
            });
        }
    }
    const errorGroups = Array.from(groupMap.values())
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
    // Derive inflection / breaking point from snapshots
    let firstErrorElapsedSec = null;
    let peakErrorElapsedSec = null;
    let peakErrorRate = -1;
    let breakingPointConcurrency = null;
    let breakingPointRps = null;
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
/**
 * Flags whether the most recent run in a chronological (oldest-first) series
 * regressed p99 latency by more than `thresholdPercent` versus the run
 * before it. Runs with a null p99 (e.g. zero requests) are ignored.
 */
export function detectP99Regression(runs, thresholdPercent = 10) {
    const withP99 = runs.filter((r) => r.p99Ms !== null);
    if (withP99.length < 2) {
        return false;
    }
    const previous = withP99[withP99.length - 2].p99Ms;
    const latest = withP99[withP99.length - 1].p99Ms;
    if (previous <= 0) {
        return false;
    }
    return (latest - previous) / previous > thresholdPercent / 100;
}
//# sourceMappingURL=metrics.js.map