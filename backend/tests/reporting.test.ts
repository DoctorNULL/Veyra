import { describe, expect, it } from "vitest";
import { csvEscape } from "../src/reporting/csv.js";
import { buildStressRunCsv, buildTestRunCsv } from "../src/reporting/csvReport.js";
import { buildStressRunHtml, buildTestRunHtml } from "../src/reporting/htmlReport.js";
import { buildJUnitXml } from "../src/reporting/junitReport.js";
import type { Project } from "../src/models/project.model.js";
import type { TestRunDetail } from "../src/models/testRun.model.js";
import type { StressResultRow, StressRunDetail } from "../src/models/stressTest.model.js";

function project(): Project {
  return {
    schemaVersion: 1,
    id: "p1",
    slug: "demo",
    name: "Demo <Project>",
    description: "",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    settings: {} as Project["settings"],
    requests: [],
    categories: [],
    variables: [],
    environments: [],
    activeEnvironmentId: null,
    authentication: null,
    cookies: [],
    testCases: [],
    stressConfigurations: []
  } as unknown as Project;
}

function testRun(): TestRunDetail {
  return {
    id: "run-1",
    projectSlug: "demo",
    startedAt: "2026-01-01T00:00:00.000Z",
    finishedAt: "2026-01-01T00:00:05.000Z",
    totalCount: 2,
    passedCount: 1,
    failedCount: 1,
    results: [
      {
        id: "r1",
        runId: "run-1",
        testCaseId: "tc1",
        requestId: "req1",
        testCaseName: "Status is 200",
        passed: true,
        statusCode: 200,
        timingMs: 12,
        errorMessage: null,
        assertions: [{ assertionId: "a1", type: "status_code_equals", passed: true }],
        createdAt: "2026-01-01T00:00:01.000Z"
      },
      {
        id: "r2",
        runId: "run-1",
        testCaseId: "tc2",
        requestId: "req2",
        testCaseName: "Body has \"id\"",
        passed: false,
        statusCode: 404,
        timingMs: 8,
        errorMessage: "Expected status 200, got 404",
        assertions: [{ assertionId: "a2", type: "status_code_equals", passed: false, message: "Expected 200, got 404" }],
        createdAt: "2026-01-01T00:00:02.000Z"
      }
    ]
  };
}

function stressRun(): StressRunDetail {
  return {
    id: "run-2",
    projectSlug: "demo",
    stressConfigId: "cfg-1",
    stressConfigName: "Load test",
    requestId: "req-1",
    pattern: { type: "constant", concurrency: 5, durationSec: 10 },
    status: "completed",
    startedAt: "2026-01-01T00:00:00.000Z",
    finishedAt: "2026-01-01T00:00:10.000Z",
    totalCount: 2,
    errorCount: 1,
    rpsAvg: 0.2,
    p50Ms: 10,
    p95Ms: 15,
    p99Ms: 20,
    maxConcurrencyReached: 5,
    alertTriggered: true,
    metrics: []
  };
}

const stressResults: StressResultRow[] = [
  { sequence: 1, ok: true, statusCode: 200, timingMs: 10, errorType: null, errorMessage: null },
  { sequence: 2, ok: false, statusCode: null, timingMs: null, errorType: "timeout", errorMessage: "Request timed out" }
];

describe("csvEscape", () => {
  it("quotes fields containing commas, quotes, or newlines", () => {
    expect(csvEscape("plain")).toBe("plain");
    expect(csvEscape("a,b")).toBe('"a,b"');
    expect(csvEscape('say "hi"')).toBe('"say ""hi"""');
    expect(csvEscape(null)).toBe("");
    expect(csvEscape(true)).toBe("true");
  });
});

describe("buildTestRunCsv", () => {
  it("emits one row per test case result with an assertion pass count", () => {
    const csv = buildTestRunCsv(testRun());
    const lines = csv.split("\n");
    expect(lines[0]).toBe("testCaseName,requestId,passed,statusCode,timingMs,errorMessage,assertionsPassed,assertionsTotal");
    expect(lines).toHaveLength(3);
    expect(lines[2]).toContain("Expected status 200, got 404");
  });
});

describe("buildStressRunCsv", () => {
  it("emits one row per dispatched request", () => {
    const csv = buildStressRunCsv(stressRun(), stressResults);
    const lines = csv.split("\n");
    expect(lines[0]).toBe("sequence,ok,statusCode,timingMs,errorType,errorMessage");
    expect(lines).toHaveLength(3);
    expect(lines[2]).toContain("timeout");
  });
});

describe("buildJUnitXml", () => {
  it("produces a testsuite with one testcase per result and a failure element for failures", () => {
    const xml = buildJUnitXml(project(), testRun());
    expect(xml).toContain('<testsuite name="Demo &lt;Project&gt;" tests="2" failures="1"');
    expect(xml).toContain('<testcase name="Status is 200"');
    expect(xml).toContain("<failure message=");
  });
});

describe("buildTestRunHtml", () => {
  it("embeds the project name, summary stats, and per-result rows", () => {
    const html = buildTestRunHtml(project(), testRun());
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain("Demo &lt;Project&gt;");
    expect(html).toContain("Status is 200");
    expect(html).toContain("FAIL");
  });
});

describe("buildStressRunHtml", () => {
  it("embeds run stats and a sample of results, noting truncation past 500 rows", () => {
    const html = buildStressRunHtml(project(), stressRun(), stressResults);
    expect(html).toContain("Alert triggered");
    expect(html).toContain("Load test");
    expect(html).not.toContain("Showing first 500");
  });
});
