import crypto from "node:crypto";
import { toExecuteInput } from "../services/requestBuilder.service.js";
import { NotFoundError } from "../utils/errors.js";
import { evaluate } from "./assertionEvaluator.js";
import { analyzeTestRun } from "./testAnalysis.service.js";
/**
 * Runs an ad-hoc batch of test cases and persists the outcome.
 *
 * For each test case:
 * - If the test case has its own `body` override (e.g. mutated body),
 *   the base request is dispatched with the test case's body without mutating the base request.
 * - If the test case does not override the body and shares a request with other non-mutated cases,
 *   the base request is dispatched once and shared.
 *
 * Post-execution analysis (resilience scoring, status distribution, latency percentiles,
 * mutation breakdown, and actionable insights) is computed and attached.
 */
export class TestRunnerService {
    repository;
    executeService;
    testRunRepository;
    constructor(repository, executeService, testRunRepository) {
        this.repository = repository;
        this.executeService = executeService;
        this.testRunRepository = testRunRepository;
    }
    async runBatch(projectSlug, testCaseIds) {
        const project = await this.repository.read(projectSlug);
        const testCases = testCaseIds.map((id) => {
            const testCase = project.testCases.find((t) => t.id === id);
            if (!testCase) {
                throw new NotFoundError(`Test case "${id}" was not found`);
            }
            return testCase;
        });
        // Cache results for base requests without body overrides
        const baseResultByRequestId = new Map();
        const runId = crypto.randomUUID();
        const startedAt = new Date().toISOString();
        this.testRunRepository.createRun({ id: runId, projectSlug, startedAt });
        let passedCount = 0;
        let failedCount = 0;
        const results = [];
        for (const testCase of testCases) {
            const baseRequest = project.requests.find((r) => r.id === testCase.requestId);
            const hasOverrides = testCase.body !== undefined ||
                testCase.queryParams !== undefined ||
                testCase.pathParams !== undefined ||
                testCase.headers !== undefined;
            let executeResult;
            if (!baseRequest) {
                executeResult = {
                    ok: false,
                    request: { method: "", url: "", headers: {} },
                    error: { type: "unknown", message: `Request "${testCase.requestId}" was not found` }
                };
            }
            else if (hasOverrides) {
                // Dispatches the request with the test case's overrides; leaves the base request unchanged
                const input = toExecuteInput(baseRequest);
                if (testCase.body !== undefined)
                    input.body = testCase.body;
                if (testCase.queryParams !== undefined)
                    input.queryParams = testCase.queryParams;
                if (testCase.pathParams !== undefined)
                    input.pathParams = testCase.pathParams;
                if (testCase.headers !== undefined)
                    input.headers = testCase.headers;
                executeResult = await this.executeService.execute(projectSlug, input);
            }
            else {
                // Base request without override: compute or use cached result
                if (!baseResultByRequestId.has(testCase.requestId)) {
                    baseResultByRequestId.set(testCase.requestId, await this.executeService.execute(projectSlug, toExecuteInput(baseRequest)));
                }
                executeResult = baseResultByRequestId.get(testCase.requestId);
            }
            const outcomes = testCase.assertions.map((assertion) => evaluate(assertion, executeResult));
            const passed = outcomes.every((outcome) => outcome.passed);
            passed ? passedCount++ : failedCount++;
            const result = {
                id: crypto.randomUUID(),
                runId,
                testCaseId: testCase.id,
                requestId: testCase.requestId,
                testCaseName: testCase.name,
                mutationType: testCase.mutationType ?? "none",
                passed,
                statusCode: executeResult.response?.statusCode ?? null,
                timingMs: executeResult.timingMs ?? null,
                errorMessage: executeResult.error?.message ?? null,
                assertions: outcomes,
                tlsVerified: executeResult.tlsVerified ?? null,
                createdAt: new Date().toISOString()
            };
            this.testRunRepository.addResult(result);
            results.push(result);
        }
        const finishedAt = new Date().toISOString();
        const totalCount = testCases.length;
        this.testRunRepository.finishRun(runId, { finishedAt, totalCount, passedCount, failedCount });
        const detail = {
            id: runId,
            projectSlug,
            startedAt,
            finishedAt,
            totalCount,
            passedCount,
            failedCount,
            results
        };
        const analysis = analyzeTestRun(detail, testCases);
        detail.analysis = analysis;
        return detail;
    }
    async listRuns(projectSlug, limit) {
        return this.testRunRepository.listRuns(projectSlug, limit);
    }
    async getRun(projectSlug, runId) {
        const run = this.testRunRepository.getRun(runId);
        if (!run || run.projectSlug !== projectSlug) {
            throw new NotFoundError(`Test run "${runId}" was not found`);
        }
        // Attach analysis
        try {
            const project = await this.repository.read(projectSlug);
            run.analysis = analyzeTestRun(run, project.testCases);
        }
        catch {
            run.analysis = analyzeTestRun(run, []);
        }
        return run;
    }
}
//# sourceMappingURL=testRunner.service.js.map