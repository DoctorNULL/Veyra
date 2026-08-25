import { describe, expect, it } from "vitest";
import Database from "better-sqlite3";
import { openDatabase, runMigrations } from "../src/repositories/database.js";
import type { Migration } from "../src/repositories/migrations.js";

describe("openDatabase", () => {
  it("opens an in-memory database with migrations applied", () => {
    const db = openDatabase(":memory:");

    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all()
      .map((row) => (row as { name: string }).name);

    expect(tables).toContain("schema_migrations");
    expect(tables).toContain("meta");
    db.close();
  });

  it("enables foreign key enforcement", () => {
    const db = openDatabase(":memory:");
    expect(db.pragma("foreign_keys", { simple: true })).toBe(1);
    db.close();
  });
});

describe("runMigrations", () => {
  const migrations: Migration[] = [
    { id: 1, name: "first", up: "CREATE TABLE alpha (id INTEGER PRIMARY KEY);" },
    { id: 2, name: "second", up: "CREATE TABLE beta (id INTEGER PRIMARY KEY);" }
  ];

  it("applies pending migrations and records them", () => {
    const db = new Database(":memory:");

    expect(runMigrations(db, migrations)).toBe(2);
    expect(db.prepare("SELECT COUNT(*) AS n FROM schema_migrations").get()).toEqual({ n: 2 });
    db.close();
  });

  it("is idempotent across repeated runs", () => {
    const db = new Database(":memory:");

    runMigrations(db, migrations);
    expect(runMigrations(db, migrations)).toBe(0);
    db.close();
  });

  it("applies only migrations added since the last run", () => {
    const db = new Database(":memory:");
    runMigrations(db, migrations);

    const extended = [...migrations, { id: 3, name: "third", up: "CREATE TABLE gamma (id INTEGER);" }];
    expect(runMigrations(db, extended)).toBe(1);

    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all()
      .map((row) => (row as { name: string }).name);
    expect(tables).toContain("gamma");
    db.close();
  });

  it("leaves nothing applied when a migration fails", () => {
    const db = new Database(":memory:");
    const broken: Migration[] = [{ id: 1, name: "broken", up: "CREATE TABLE ( invalid sql" }];

    expect(() => runMigrations(db, broken)).toThrow();
    expect(db.prepare("SELECT COUNT(*) AS n FROM schema_migrations").get()).toEqual({ n: 0 });
    db.close();
  });
});
