/**
 * Schema migrations for the local SQLite database.
 *
 * Migrations are append-only and run in order. Adding a migration means adding
 * an entry here — never editing one that has already shipped, since existing
 * databases will have recorded it as applied.
 */
export interface Migration {
  readonly id: number;
  readonly name: string;
  readonly up: string;
}

export const MIGRATIONS: readonly Migration[] = [
  {
    id: 1,
    name: "create_meta",
    up: `
      CREATE TABLE IF NOT EXISTS meta (
        key   TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
    `
  },
  {
    id: 2,
    name: "create_test_run_tables",
    up: `
      CREATE TABLE IF NOT EXISTS test_runs (
        id           TEXT PRIMARY KEY,
        project_slug TEXT NOT NULL,
        started_at   TEXT NOT NULL,
        finished_at  TEXT,
        total_count  INTEGER NOT NULL DEFAULT 0,
        passed_count INTEGER NOT NULL DEFAULT 0,
        failed_count INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_test_runs_project_slug
        ON test_runs (project_slug, started_at DESC);

      CREATE TABLE IF NOT EXISTS test_run_results (
        id              TEXT PRIMARY KEY,
        run_id          TEXT NOT NULL REFERENCES test_runs(id) ON DELETE CASCADE,
        test_case_id    TEXT NOT NULL,
        request_id      TEXT NOT NULL,
        test_case_name  TEXT NOT NULL,
        passed          INTEGER NOT NULL,
        status_code     INTEGER,
        timing_ms       REAL,
        error_message   TEXT,
        assertions_json TEXT NOT NULL,
        created_at      TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_test_run_results_run_id
        ON test_run_results (run_id);
    `
  },
  {
    id: 3,
    name: "create_stress_run_tables",
    up: `
      CREATE TABLE IF NOT EXISTS stress_runs (
        id                       TEXT PRIMARY KEY,
        project_slug             TEXT NOT NULL,
        stress_config_id         TEXT NOT NULL,
        stress_config_name       TEXT NOT NULL,
        request_id               TEXT NOT NULL,
        pattern_json             TEXT NOT NULL,
        status                   TEXT NOT NULL,
        started_at               TEXT NOT NULL,
        finished_at              TEXT,
        total_count              INTEGER NOT NULL DEFAULT 0,
        error_count              INTEGER NOT NULL DEFAULT 0,
        rps_avg                  REAL,
        p50_ms                   REAL,
        p95_ms                   REAL,
        p99_ms                   REAL,
        max_concurrency_reached  INTEGER NOT NULL DEFAULT 0,
        alert_triggered          INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_stress_runs_project_slug
        ON stress_runs (project_slug, started_at DESC);

      CREATE TABLE IF NOT EXISTS stress_results (
        id            TEXT PRIMARY KEY,
        run_id        TEXT NOT NULL REFERENCES stress_runs(id) ON DELETE CASCADE,
        sequence      INTEGER NOT NULL,
        ok            INTEGER NOT NULL,
        status_code   INTEGER,
        timing_ms     REAL,
        error_type    TEXT,
        error_message TEXT,
        created_at    TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_stress_results_run_id
        ON stress_results (run_id);

      CREATE TABLE IF NOT EXISTS stress_metrics (
        id                  TEXT PRIMARY KEY,
        run_id              TEXT NOT NULL REFERENCES stress_runs(id) ON DELETE CASCADE,
        elapsed_sec         REAL NOT NULL,
        active_concurrency  INTEGER NOT NULL,
        request_count       INTEGER NOT NULL,
        rps                 REAL NOT NULL,
        p50_ms              REAL,
        p95_ms              REAL,
        p99_ms              REAL,
        error_rate_percent  REAL NOT NULL,
        created_at          TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_stress_metrics_run_id
        ON stress_metrics (run_id);
    `
  },
  {
    id: 4,
    name: "add_tls_verified_columns",
    up: `
      ALTER TABLE stress_runs ADD COLUMN tls_verified INTEGER;
      ALTER TABLE test_run_results ADD COLUMN tls_verified INTEGER;
    `
  }
];
