import type { Database as SqliteDatabase } from "better-sqlite3";
import type { StressPattern, StressResultRow, StressRunStatus, StressRunSummary, StressMetricsSnapshot, StressRunDetail } from "../models/stressTest.model.js";

interface StressRunRow {
  id: string;
  project_slug: string;
  stress_config_id: string;
  stress_config_name: string;
  request_id: string;
  pattern_json: string;
  status: string;
  started_at: string;
  finished_at: string | null;
  total_count: number;
  error_count: number;
  rps_avg: number | null;
  p50_ms: number | null;
  p95_ms: number | null;
  p99_ms: number | null;
  max_concurrency_reached: number;
  alert_triggered: number;
  tls_verified: number | null;
}

interface StressMetricRow {
  elapsed_sec: number;
  active_concurrency: number;
  request_count: number;
  rps: number;
  p50_ms: number | null;
  p95_ms: number | null;
  p99_ms: number | null;
  error_rate_percent: number;
}

function rowToSummary(row: StressRunRow): StressRunSummary {
  return {
    id: row.id,
    projectSlug: row.project_slug,
    stressConfigId: row.stress_config_id,
    stressConfigName: row.stress_config_name,
    requestId: row.request_id,
    pattern: JSON.parse(row.pattern_json) as StressPattern,
    status: row.status as StressRunStatus,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    totalCount: row.total_count,
    errorCount: row.error_count,
    rpsAvg: row.rps_avg,
    p50Ms: row.p50_ms,
    p95Ms: row.p95_ms,
    p99Ms: row.p99_ms,
    maxConcurrencyReached: row.max_concurrency_reached,
    alertTriggered: row.alert_triggered === 1,
    tlsVerified: row.tls_verified === null ? null : row.tls_verified === 1
  };
}

function rowToSnapshot(row: StressMetricRow): StressMetricsSnapshot {
  const errorCount = Math.round((row.error_rate_percent / 100) * row.request_count);
  return {
    elapsedSec: row.elapsed_sec,
    activeConcurrency: row.active_concurrency,
    requestCount: row.request_count,
    rps: row.rps,
    p50Ms: row.p50_ms,
    p95Ms: row.p95_ms,
    p99Ms: row.p99_ms,
    errorRatePercent: row.error_rate_percent,
    errorCount,
    errorRps: row.rps > 0 && row.request_count > 0 ? (errorCount / (row.request_count / row.rps)) : 0
  };
}

/**
 * Persists stress run history in SQLite. Stress config *definitions* stay in
 * project.json (mirrors TestRunRepository's split for test cases) — this
 * repository only records what happened when a run executed, plus the raw
 * per-request results and periodic metrics snapshots that drive the live
 * chart and CSV/JSON export.
 */
export class StressRunRepository {
  constructor(private readonly db: SqliteDatabase) {}

  createRun(input: {
    id: string;
    projectSlug: string;
    stressConfigId: string;
    stressConfigName: string;
    requestId: string;
    pattern: StressPattern;
    startedAt: string;
    tlsVerified: boolean;
  }): void {
    this.db
      .prepare(
        `INSERT INTO stress_runs
          (id, project_slug, stress_config_id, stress_config_name, request_id, pattern_json, status, started_at, tls_verified)
         VALUES (?, ?, ?, ?, ?, ?, 'running', ?, ?)`
      )
      .run(
        input.id,
        input.projectSlug,
        input.stressConfigId,
        input.stressConfigName,
        input.requestId,
        JSON.stringify(input.pattern),
        input.startedAt,
        input.tlsVerified ? 1 : 0
      );
  }

  finishRun(
    runId: string,
    input: {
      status: StressRunStatus;
      finishedAt: string;
      totalCount: number;
      errorCount: number;
      rpsAvg: number | null;
      p50Ms: number | null;
      p95Ms: number | null;
      p99Ms: number | null;
      maxConcurrencyReached: number;
      alertTriggered: boolean;
    }
  ): void {
    this.db
      .prepare(
        `UPDATE stress_runs SET
          status = ?, finished_at = ?, total_count = ?, error_count = ?,
          rps_avg = ?, p50_ms = ?, p95_ms = ?, p99_ms = ?,
          max_concurrency_reached = ?, alert_triggered = ?
         WHERE id = ?`
      )
      .run(
        input.status,
        input.finishedAt,
        input.totalCount,
        input.errorCount,
        input.rpsAvg,
        input.p50Ms,
        input.p95Ms,
        input.p99Ms,
        input.maxConcurrencyReached,
        input.alertTriggered ? 1 : 0,
        runId
      );
  }

  /** Bulk insert wrapped in one transaction, so a busy run isn't fsyncing once per HTTP request. */
  insertResultsBatch(runId: string, results: StressResultRow[], createdAt: string): void {
    if (results.length === 0) {
      return;
    }
    const insert = this.db.prepare(
      `INSERT INTO stress_results (id, run_id, sequence, ok, status_code, timing_ms, error_type, error_message, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertAll = this.db.transaction((rows: StressResultRow[]) => {
      for (const row of rows) {
        insert.run(
          `${runId}-${row.sequence}`,
          runId,
          row.sequence,
          row.ok ? 1 : 0,
          row.statusCode,
          row.timingMs,
          row.errorType,
          row.errorMessage,
          createdAt
        );
      }
    });
    insertAll(results);
  }

  addMetricSnapshot(runId: string, snapshot: StressMetricsSnapshot, createdAt: string): void {
    this.db
      .prepare(
        `INSERT INTO stress_metrics
          (id, run_id, elapsed_sec, active_concurrency, request_count, rps, p50_ms, p95_ms, p99_ms, error_rate_percent, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        `${runId}-${createdAt}-${snapshot.elapsedSec}`,
        runId,
        snapshot.elapsedSec,
        snapshot.activeConcurrency,
        snapshot.requestCount,
        snapshot.rps,
        snapshot.p50Ms,
        snapshot.p95Ms,
        snapshot.p99Ms,
        snapshot.errorRatePercent,
        createdAt
      );
  }

  getRun(runId: string): StressRunDetail | null {
    const row = this.db.prepare(`SELECT * FROM stress_runs WHERE id = ?`).get(runId) as StressRunRow | undefined;
    if (!row) {
      return null;
    }
    const metricRows = this.db
      .prepare(`SELECT * FROM stress_metrics WHERE run_id = ? ORDER BY elapsed_sec ASC`)
      .all(runId) as StressMetricRow[];
    return { ...rowToSummary(row), metrics: metricRows.map(rowToSnapshot) };
  }

  listRuns(projectSlug: string, limit = 50): StressRunSummary[] {
    const rows = this.db
      .prepare(`SELECT * FROM stress_runs WHERE project_slug = ? ORDER BY started_at DESC LIMIT ?`)
      .all(projectSlug, limit) as StressRunRow[];
    return rows.map(rowToSummary);
  }

  /** Most recent `limit` completed/stopped/failed runs for one config, oldest first (for a trend chart). */
  listRunsForConfig(stressConfigId: string, limit = 20): StressRunSummary[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM (
           SELECT * FROM stress_runs WHERE stress_config_id = ? AND status != 'running' ORDER BY started_at DESC LIMIT ?
         ) ORDER BY started_at ASC`
      )
      .all(stressConfigId, limit) as StressRunRow[];
    return rows.map(rowToSummary);
  }

  listResults(runId: string): StressResultRow[] {
    const rows = this.db
      .prepare(`SELECT * FROM stress_results WHERE run_id = ? ORDER BY sequence ASC`)
      .all(runId) as Array<{
        sequence: number;
        ok: number;
        status_code: number | null;
        timing_ms: number | null;
        error_type: string | null;
        error_message: string | null;
      }>;
    return rows.map((row) => ({
      sequence: row.sequence,
      ok: row.ok === 1,
      statusCode: row.status_code,
      timingMs: row.timing_ms,
      errorType: row.error_type,
      errorMessage: row.error_message
    }));
  }

  /** Called when a project is deleted, so its run history doesn't linger as orphaned rows. */
  purgeForProject(projectSlug: string): void {
    this.db.prepare(`DELETE FROM stress_runs WHERE project_slug = ?`).run(projectSlug);
  }
}
