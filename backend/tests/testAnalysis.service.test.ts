import { describe, expect, it } from "vitest";
import { analyzeTestRun } from "../src/testing/testAnalysis.service.js";
import type { TestCase } from "../src/schemas/testCase.schema.js";
import type { TestRunDetail } from "../src/models/testRun.model.js";

describe("TestRunAnalysisService", () => {
  it("returns empty analysis when run has no results", () => {
    const run: TestRunDetail = {
      id: "run-1",
      projectSlug: "demo",
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      totalCount: 0,
      passedCount: 0,
      failedCount: 0,
      results: []
    };

    const analysis = analyzeTestRun(run, []);
    expect(analysis.totalCases).toBe(0);
    expect(analysis.resilienceScore).toBe(100);
    expect(analysis.resilienceGrade).toBe("A");
  });

  it("calculates correct resilience score, grade, status code distribution, and insights for mixed results", () => {
    const run: TestRunDetail = {
      id: "run-2",
      projectSlug: "demo",
      startedAt: new Date().toISOString(),
      finishedAt: new Date().toISOString(),
      totalCount: 4,
      passedCount: 3,
      failedCount: 1,
      results: [
        {
          id: "res-1",
          runId: "run-2",
          testCaseId: "tc-1",
          requestId: "req-1",
          testCaseName: "Status & SLA",
          mutationType: "none",
          passed: true,
          statusCode: 200,
          timingMs: 45,
          errorMessage: null,
          assertions: [],
          tlsVerified: null,
          createdAt: new Date().toISOString()
        },
        {
          id: "res-2",
          runId: "run-2",
          testCaseId: "tc-2",
          requestId: "req-1",
          testCaseName: "Missing 'name'",
          mutationType: "removed_fields",
          passed: true,
          statusCode: 400,
          timingMs: 60,
          errorMessage: null,
          assertions: [],
          tlsVerified: null,
          createdAt: new Date().toISOString()
        },
        {
          id: "res-3",
          runId: "run-2",
          testCaseId: "tc-3",
          requestId: "req-1",
          testCaseName: "Unexpected Extra Fields",
          mutationType: "added_fields",
          passed: true,
          statusCode: 422,
          timingMs: 70,
          errorMessage: null,
          assertions: [],
          tlsVerified: null,
          createdAt: new Date().toISOString()
        },
        {
          id: "res-4",
          runId: "run-2",
          testCaseId: "tc-4",
          requestId: "req-1",
          testCaseName: "Buffer Overflow",
          mutationType: "overflow_payload",
          passed: false,
          statusCode: 500,
          timingMs: 500,
          errorMessage: "Internal server crash",
          assertions: [],
          tlsVerified: null,
          createdAt: new Date().toISOString()
        }
      ]
    };

    const testCases: TestCase[] = [
      { id: "tc-1", requestId: "req-1", name: "Status & SLA", description: "", source: "generated", mutationType: "none", mutationDescription: "", enabled: true, assertions: [], createdAt: "", updatedAt: "" },
      { id: "tc-2", requestId: "req-1", name: "Missing 'name'", description: "", source: "generated", mutationType: "removed_fields", mutationDescription: "", enabled: true, assertions: [], createdAt: "", updatedAt: "" },
      { id: "tc-3", requestId: "req-1", name: "Unexpected Extra Fields", description: "", source: "generated", mutationType: "added_fields", mutationDescription: "", enabled: true, assertions: [], createdAt: "", updatedAt: "" },
      { id: "tc-4", requestId: "req-1", name: "Buffer Overflow", description: "", source: "generated", mutationType: "overflow_payload", mutationDescription: "", enabled: true, assertions: [], createdAt: "", updatedAt: "" }
    ];

    const analysis = analyzeTestRun(run, testCases);

    expect(analysis.totalCases).toBe(4);
    expect(analysis.passedCases).toBe(3);
    expect(analysis.failedCases).toBe(1);
    expect(analysis.crashed5xxCases).toBe(1);

    expect(analysis.statusDistribution.success2xx).toBe(1);
    expect(analysis.statusDistribution.clientError4xx).toBe(2);
    expect(analysis.statusDistribution.serverError5xx).toBe(1);

    expect(analysis.latency.minMs).toBe(45);
    expect(analysis.latency.maxMs).toBe(500);

    expect(analysis.mutationBreakdown.length).toBe(4);
    const overflowItem = analysis.mutationBreakdown.find((b) => b.category === "overflow_payload");
    expect(overflowItem).toBeDefined();
    expect(overflowItem?.crashed5xx).toBe(1);
    expect(overflowItem?.failed).toBe(1);

    // Should detect critical 500 crash insight and overflow vulnerability
    expect(analysis.insights.some((i) => i.severity === "critical" && i.id === "server-crashes-detected")).toBe(true);
    expect(analysis.insights.some((i) => i.id === "overflow-vulnerability")).toBe(true);
  });
});
