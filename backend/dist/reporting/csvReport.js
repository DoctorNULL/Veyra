import { csvRow } from "./csv.js";
export function buildTestRunCsv(run) {
    const header = "testCaseName,requestId,passed,statusCode,timingMs,errorMessage,assertionsPassed,assertionsTotal";
    const rows = run.results.map((r) => csvRow([
        r.testCaseName,
        r.requestId,
        r.passed,
        r.statusCode,
        r.timingMs,
        r.errorMessage,
        r.assertions.filter((a) => a.passed).length,
        r.assertions.length
    ]));
    return [header, ...rows].join("\n");
}
export function buildStressRunCsv(_summary, results) {
    const header = "sequence,ok,statusCode,timingMs,errorType,errorMessage";
    const rows = results.map((r) => csvRow([r.sequence, r.ok, r.statusCode, r.timingMs, r.errorType, r.errorMessage]));
    return [header, ...rows].join("\n");
}
//# sourceMappingURL=csvReport.js.map