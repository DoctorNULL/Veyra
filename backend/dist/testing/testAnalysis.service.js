/**
 * Calculates percentiles from sorted numeric timings.
 */
function calculatePercentile(sorted, p) {
    if (sorted.length === 0)
        return 0;
    const index = Math.ceil((p / 100) * sorted.length) - 1;
    return sorted[Math.max(0, Math.min(index, sorted.length - 1))];
}
/**
 * Assigns a letter grade (A+, A, B, C, D, F) based on a numeric score (0-100).
 */
function calculateGrade(score) {
    if (score >= 97)
        return "A+";
    if (score >= 90)
        return "A";
    if (score >= 80)
        return "B";
    if (score >= 70)
        return "C";
    if (score >= 60)
        return "D";
    return "F";
}
export function analyzeTestRun(run, testCases = []) {
    const results = run.results;
    const total = results.length;
    if (total === 0) {
        return {
            resilienceGrade: "A",
            resilienceScore: 100,
            summaryText: "No test cases were executed in this run.",
            totalCases: 0,
            passedCases: 0,
            failedCases: 0,
            crashed5xxCases: 0,
            statusDistribution: {
                success2xx: 0,
                redirect3xx: 0,
                clientError4xx: 0,
                serverError5xx: 0,
                networkErrors: 0
            },
            latency: {
                minMs: 0,
                avgMs: 0,
                medianMs: 0,
                p90Ms: 0,
                p95Ms: 0,
                maxMs: 0
            },
            mutationBreakdown: [],
            insights: []
        };
    }
    // 1. Status Code Distribution
    let success2xx = 0;
    let redirect3xx = 0;
    let clientError4xx = 0;
    let serverError5xx = 0;
    let networkErrors = 0;
    const validTimings = [];
    const testCaseMap = new Map(testCases.map((tc) => [tc.id, tc]));
    for (const r of results) {
        if (r.timingMs !== null && r.timingMs >= 0) {
            validTimings.push(r.timingMs);
        }
        if (r.statusCode !== null) {
            if (r.statusCode >= 200 && r.statusCode < 300)
                success2xx++;
            else if (r.statusCode >= 300 && r.statusCode < 400)
                redirect3xx++;
            else if (r.statusCode >= 400 && r.statusCode < 500)
                clientError4xx++;
            else if (r.statusCode >= 500)
                serverError5xx++;
        }
        else {
            networkErrors++;
        }
    }
    // 2. Latency Metrics
    validTimings.sort((a, b) => a - b);
    const minMs = validTimings.length > 0 ? validTimings[0] : 0;
    const maxMs = validTimings.length > 0 ? validTimings[validTimings.length - 1] : 0;
    const avgMs = validTimings.length > 0 ? Math.round(validTimings.reduce((sum, t) => sum + t, 0) / validTimings.length) : 0;
    const medianMs = calculatePercentile(validTimings, 50);
    const p90Ms = calculatePercentile(validTimings, 90);
    const p95Ms = calculatePercentile(validTimings, 95);
    // 3. Mutation Breakdown
    const categories = [
        "baseline",
        "removed_fields",
        "added_fields",
        "overflow_payload",
        "type_mutation"
    ];
    const breakdownMap = new Map([
        ["baseline", { label: "Baseline & SLA", total: 0, passed: 0, failed: 0, crashed5xx: 0, timings: [] }],
        ["removed_fields", { label: "Removed Fields", total: 0, passed: 0, failed: 0, crashed5xx: 0, timings: [] }],
        ["added_fields", { label: "Added & Extra Fields", total: 0, passed: 0, failed: 0, crashed5xx: 0, timings: [] }],
        ["overflow_payload", { label: "Buffer & Boundary Overflow", total: 0, passed: 0, failed: 0, crashed5xx: 0, timings: [] }],
        ["type_mutation", { label: "Type Mutations", total: 0, passed: 0, failed: 0, crashed5xx: 0, timings: [] }]
    ]);
    for (const r of results) {
        const tc = testCaseMap.get(r.testCaseId);
        let mutType = "baseline";
        const explicitType = r.mutationType || tc?.mutationType;
        if (explicitType === "removed_fields" || explicitType === "empty_payload") {
            mutType = "removed_fields";
        }
        else if (explicitType === "added_fields") {
            mutType = "added_fields";
        }
        else if (explicitType === "overflow_payload") {
            mutType = "overflow_payload";
        }
        else if (explicitType === "type_mutation") {
            mutType = "type_mutation";
        }
        else {
            mutType = "baseline";
        }
        const item = breakdownMap.get(mutType);
        item.total++;
        if (r.passed)
            item.passed++;
        else
            item.failed++;
        if (r.statusCode !== null && r.statusCode >= 500) {
            item.crashed5xx++;
        }
        if (r.timingMs !== null) {
            item.timings.push(r.timingMs);
        }
    }
    const mutationBreakdown = [];
    for (const [cat, data] of breakdownMap.entries()) {
        if (data.total > 0) {
            const avgLatencyMs = data.timings.length > 0
                ? Math.round(data.timings.reduce((s, t) => s + t, 0) / data.timings.length)
                : 0;
            mutationBreakdown.push({
                category: cat,
                label: data.label,
                total: data.total,
                passed: data.passed,
                failed: data.failed,
                crashed5xx: data.crashed5xx,
                avgLatencyMs
            });
        }
    }
    // 4. Resilience Scoring
    // Base pass rate accounts for 60%
    const passRate = run.passedCount / total;
    let score = passRate * 60;
    // Server 5xx crash penalty: severe penalty (up to 30 points deducted)
    const crashRate = serverError5xx / total;
    const crashPenalty = Math.min(30, crashRate * 100);
    score += 30 - crashPenalty;
    // Latency stability bonus (up to 10 points): p95 under 1000ms gets full bonus
    if (p95Ms < 500) {
        score += 10;
    }
    else if (p95Ms < 1500) {
        score += 7;
    }
    else if (p95Ms < 3000) {
        score += 4;
    }
    const finalScore = Math.max(0, Math.min(100, Math.round(score)));
    const resilienceGrade = calculateGrade(finalScore);
    // 5. Generate Actionable Insights & Recommendations
    const insights = [];
    // Insight: 500 Internal Server Errors on Mutated Payloads
    if (serverError5xx > 0) {
        insights.push({
            id: "server-crashes-detected",
            severity: "critical",
            title: "Unhandled Server Exceptions (500 Error)",
            description: `${serverError5xx} test case${serverError5xx === 1 ? "" : "s"} resulted in HTTP 500 Internal Server Error. The API crashed instead of returning a controlled client error (e.g. 400 Bad Request or 422 Unprocessable Entity).`,
            recommendation: "Add schema/payload validation middleware and try-catch error handlers on endpoints to handle malformed inputs gracefully.",
            affectedCount: serverError5xx
        });
    }
    // Insight: Overflow payload performance / resilience
    const overflowItem = breakdownMap.get("overflow_payload");
    if (overflowItem && overflowItem.total > 0) {
        const avgLatency = overflowItem.timings.length > 0
            ? Math.round(overflowItem.timings.reduce((s, t) => s + t, 0) / overflowItem.timings.length)
            : 0;
        if (overflowItem.crashed5xx > 0) {
            insights.push({
                id: "overflow-vulnerability",
                severity: "critical",
                title: "Buffer & Boundary Overflow Vulnerability",
                description: `Large string buffers (10KB+) or extreme integer boundaries triggered server errors in ${overflowItem.crashed5xx} cases.`,
                recommendation: "Enforce strict payload size limits (`body-parser` limit) and field length validations on API routes.",
                affectedCount: overflowItem.crashed5xx
            });
        }
        else if (avgLatency > 2000) {
            insights.push({
                id: "overflow-latency-spike",
                severity: "warning",
                title: "High Latency Under Large Payloads",
                description: `Average response time during buffer overflow testing was ${avgLatency}ms (exceeds 2000ms threshold).`,
                recommendation: "Optimize JSON parsing and ensure payload streaming doesn't block the event loop for large bodies."
            });
        }
        else {
            insights.push({
                id: "overflow-handled-well",
                severity: "success",
                title: "Robust Buffer & Boundary Handling",
                description: `API handled all ${overflowItem.total} buffer overflow and extreme boundary tests without server crashes.`,
                recommendation: "Keep payload limits configured in production."
            });
        }
    }
    // Insight: Missing fields handling
    const removedItem = breakdownMap.get("removed_fields");
    if (removedItem && removedItem.total > 0) {
        if (removedItem.failed > 0 && removedItem.crashed5xx === 0) {
            insights.push({
                id: "missing-field-validation",
                severity: "warning",
                title: "Missing Field Validation Discrepancy",
                description: `${removedItem.failed} tests failed when required properties were omitted from request payloads.`,
                recommendation: "Ensure validation schemas mark required fields explicitly and return HTTP 400 with descriptive error messages.",
                affectedCount: removedItem.failed
            });
        }
    }
    // Insight: High SLA compliance
    if (run.passedCount === total && serverError5xx === 0) {
        insights.push({
            id: "all-tests-passed",
            severity: "success",
            title: "All Test Cases Passed",
            description: `All ${total} test cases succeeded with 0 server errors and median latency of ${medianMs}ms.`,
            recommendation: "Ready for continuous integration regression suite."
        });
    }
    const summaryText = `${run.passedCount}/${total} test cases passed (${Math.round(passRate * 100)}%). Resilience grade is ${resilienceGrade} (${finalScore}/100)${serverError5xx > 0 ? ` with ${serverError5xx} server crash(es)` : ""}.`;
    return {
        resilienceGrade,
        resilienceScore: finalScore,
        summaryText,
        totalCases: total,
        passedCases: run.passedCount,
        failedCases: run.failedCount,
        crashed5xxCases: serverError5xx,
        statusDistribution: {
            success2xx,
            redirect3xx,
            clientError4xx,
            serverError5xx,
            networkErrors
        },
        latency: {
            minMs,
            avgMs,
            medianMs,
            p90Ms,
            p95Ms,
            maxMs
        },
        mutationBreakdown,
        insights
    };
}
//# sourceMappingURL=testAnalysis.service.js.map