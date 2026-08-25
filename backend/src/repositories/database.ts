import fs from "node:fs";
import path from "node:path";
import Database, { type Database as SqliteDatabase } from "better-sqlite3";
import { MIGRATIONS, type Migration } from "./migrations.js";

/**
 * Opens the local SQLite database and brings its schema up to date.
 *
 * Kept deliberately small: this is the persistence mechanism for execution
 * history and run metadata (spec Section 56). Project definitions stay in
 * human-readable JSON files and are not mirrored here — one source of truth
 * per kind of data, so the two can never disagree.
 */
export function openDatabase(filePath: string): SqliteDatabase {
  if (filePath !== ":memory:") {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
  }

  const db = new Database(filePath);

  // WAL keeps reads from blocking on an in-progress test run writing results.
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  runMigrations(db);
  return db;
}

export function runMigrations(db: SqliteDatabase, migrations: readonly Migration[] = MIGRATIONS): number {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id         INTEGER PRIMARY KEY,
      name       TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const applied = new Set(
    db.prepare("SELECT id FROM schema_migrations").all().map((row) => (row as { id: number }).id)
  );

  const record = db.prepare("INSERT INTO schema_migrations (id, name, applied_at) VALUES (?, ?, ?)");
  let count = 0;

  for (const migration of [...migrations].sort((a, b) => a.id - b.id)) {
    if (applied.has(migration.id)) {
      continue;
    }

    // Each migration is atomic: schema change and its bookkeeping row commit
    // together, so an interrupted run never leaves a half-applied migration.
    db.transaction(() => {
      db.exec(migration.up);
      record.run(migration.id, migration.name, new Date().toISOString());
    })();

    count += 1;
  }

  return count;
}
