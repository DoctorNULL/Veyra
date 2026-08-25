import type { Database as SqliteDatabase } from "better-sqlite3";
import type { AssertionOutcome } from "../models/testCase.model.js";
import type { TestRunDetail, TestRunResult, TestRunSummary } from "../models/testRun.model.js";

interface TestRunRow {
  id: string;
  project_slug: string;
  started_at: string;
  finished_at: string | null;
  total_count: number;
  passed_count: number;
  failed_count: number;
}

interface TestRunResultRow {
  id: string;
  run_id: string;
  test_case_id: string;
  request_id: string;
  test_case_name: string;
  passed: number;
  status_code: number | null;
  timing_ms: number | null;
  error_message: string | null;
  assertions_json: string;
  tls_verified: number | null;
  created_at: string;
}

function rowToSummary(row: TestRunRow): TestRunSummary {
  return {
    id: row.id,
    projectSlug: row.project_slug,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    totalCount: row.total_count,
    passedCount: row.passed_count,
    failedCount: row.failed_count
  };
}

function rowToResult(row: TestRunResultRow): TestRunResult {
  return {
    id: row.id,
    runId: row.run_id,
    testCaseId: row.test_case_id,
    requestId: row.request_id,
    testCaseName: row.test_case_name,
    passed: row.passed === 1,
    statusCode: row.status_code,
    timingMs: row.timing_ms,
    errorMessage: row.error_message,
    assertions: JSON.parse(row.assertions_json) as AssertionOutcome[],
    tlsVerified: row.tls_verified === null ? null : row.tls_verified === 1,
    createdAt: row.created_at
  };
}

/**
 * Persists test run history in SQLite (spec Section 56). Test case
 * *definitions* stay in project.json — this table only records what
 * happened when a batch of them ran, so `test_case_id`/`request_id` are
 * plain TEXT, not foreign keys into anything SQLite owns.
 */
export class TestRunRepository {
  constructor(private readonly db: SqliteDatabase) {}

  createRun(input: { id: string; projectSlug: string; startedAt: string }): void {
    this.db
      .prepare(`INSERT INTO test_runs (id, project_slug, started_at) VALUES (?, ?, ?)`)
      .run(input.id, input.projectSlug, input.startedAt);
  }

  finishRun(runId: string, input: { finishedAt: string; totalCount: number; passedCount: number; failedCount: number }): void {
    this.db
      .prepare(
        `UPDATE test_runs SET finished_at = ?, total_count = ?, passed_count = ?, failed_count = ? WHERE id = ?`
      )
      .run(input.finishedAt, input.totalCount, input.passedCount, input.failedCount, runId);
  }

  addResult(input: {
    id: string;
    runId: string;
    testCaseId: string;
    requestId: string;
    testCaseName: string;
    passed: boolean;
    statusCode: number | null;
    timingMs: number | null;
    errorMessage: string | null;
    assertions: AssertionOutcome[];
    tlsVerified: boolean | null;
    createdAt: string;
  }): void {
    this.db
      .prepare(
        `INSERT INTO test_run_results
          (id, run_id, test_case_id, request_id, test_case_name, passed, status_code, timing_ms, error_message, assertions_json, tls_verified, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.id,
        input.runId,
        input.testCaseId,
        input.requestId,
        input.testCaseName,
        input.passed ? 1 : 0,
        input.statusCode,
        input.timingMs,
        input.errorMessage,
        JSON.stringify(input.assertions),
        input.tlsVerified === null ? null : (input.tlsVerified ? 1 : 0),
        input.createdAt
      );
  }

  getRun(runId: string): TestRunDetail | null {
    const row = this.db.prepare(`SELECT * FROM test_runs WHERE id = ?`).get(runId) as TestRunRow | undefined;
    if (!row) {
      return null;
    }
    return { ...rowToSummary(row), results: this.listResults(runId) };
  }

  listRuns(projectSlug: string, limit = 50): TestRunSummary[] {
    const rows = this.db
      .prepare(`SELECT * FROM test_runs WHERE project_slug = ? ORDER BY started_at DESC LIMIT ?`)
      .all(projectSlug, limit) as TestRunRow[];
    return rows.map(rowToSummary);
  }

  listResults(runId: string): TestRunResult[] {
    const rows = this.db
      .prepare(`SELECT * FROM test_run_results WHERE run_id = ? ORDER BY created_at ASC`)
      .all(runId) as TestRunResultRow[];
    return rows.map(rowToResult);
  }

  /** Called when a project is deleted, so its run history doesn't linger as orphaned rows. */
  purgeForProject(projectSlug: string): void {
    this.db.prepare(`DELETE FROM test_runs WHERE project_slug = ?`).run(projectSlug);
  }
}
