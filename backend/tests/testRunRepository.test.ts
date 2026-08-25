import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "../src/repositories/database.js";
import { TestRunRepository } from "../src/repositories/testRun.repository.js";
import type { AssertionOutcome } from "../src/models/testCase.model.js";

let db: ReturnType<typeof openDatabase>;
let repository: TestRunRepository;

beforeEach(() => {
  db = openDatabase(":memory:");
  repository = new TestRunRepository(db);
});

afterEach(() => {
  db.close();
});

function outcome(passed: boolean): AssertionOutcome {
  return { assertionId: "a1", type: "status_code_equals", passed };
}

describe("TestRunRepository", () => {
  it("creates a run, adds results, and finishes it", () => {
    repository.createRun({ id: "run-1", projectSlug: "demo", startedAt: "2026-01-01T00:00:00.000Z" });
    repository.addResult({
      id: "result-1",
      runId: "run-1",
      testCaseId: "tc-1",
      requestId: "req-1",
      testCaseName: "Status is 200",
      passed: true,
      statusCode: 200,
      timingMs: 42,
      errorMessage: null,
      assertions: [outcome(true)],
      createdAt: "2026-01-01T00:00:01.000Z"
    });
    repository.finishRun("run-1", { finishedAt: "2026-01-01T00:00:02.000Z", totalCount: 1, passedCount: 1, failedCount: 0 });

    const run = repository.getRun("run-1");
    expect(run).not.toBeNull();
    expect(run!.finishedAt).toBe("2026-01-01T00:00:02.000Z");
    expect(run!.passedCount).toBe(1);
    expect(run!.results).toHaveLength(1);
    expect(run!.results[0].assertions).toEqual([outcome(true)]);
    expect(run!.results[0].passed).toBe(true);
  });

  it("returns null for a run that does not exist", () => {
    expect(repository.getRun("missing")).toBeNull();
  });

  it("lists runs for a project, most recent first, honoring the limit", () => {
    repository.createRun({ id: "run-1", projectSlug: "demo", startedAt: "2026-01-01T00:00:00.000Z" });
    repository.createRun({ id: "run-2", projectSlug: "demo", startedAt: "2026-01-02T00:00:00.000Z" });
    repository.createRun({ id: "run-3", projectSlug: "other", startedAt: "2026-01-03T00:00:00.000Z" });

    const runs = repository.listRuns("demo", 10);
    expect(runs.map((r) => r.id)).toEqual(["run-2", "run-1"]);
  });

  it("purges all runs and results for a project on delete", () => {
    repository.createRun({ id: "run-1", projectSlug: "demo", startedAt: "2026-01-01T00:00:00.000Z" });
    repository.addResult({
      id: "result-1",
      runId: "run-1",
      testCaseId: "tc-1",
      requestId: "req-1",
      testCaseName: "A",
      passed: true,
      statusCode: 200,
      timingMs: 1,
      errorMessage: null,
      assertions: [],
      createdAt: "2026-01-01T00:00:01.000Z"
    });

    repository.purgeForProject("demo");

    expect(repository.getRun("run-1")).toBeNull();
    expect(repository.listResults("run-1")).toEqual([]);
  });
});
