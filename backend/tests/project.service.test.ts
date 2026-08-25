import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openDatabase } from "../src/repositories/database.js";
import { ProjectRepository } from "../src/repositories/project.repository.js";
import { StressRunRepository } from "../src/repositories/stressRun.repository.js";
import { TestRunRepository } from "../src/repositories/testRun.repository.js";
import { ProjectService } from "../src/services/project.service.js";
import { ReportService } from "../src/reporting/report.service.js";
import { NotFoundError, ValidationError } from "../src/utils/errors.js";
import { REDACTED } from "../src/utils/redactSecrets.js";
import { makeTempProjectsDir, removeTempDir } from "./helpers/tempDir.js";

let projectsDir: string;
let service: ProjectService;

beforeEach(async () => {
  projectsDir = await makeTempProjectsDir();
  service = new ProjectService(new ProjectRepository(projectsDir));
});

afterEach(async () => {
  await removeTempDir(projectsDir);
});

describe("create", () => {
  it("creates a project with defaults applied", async () => {
    const project = await service.create({ name: "Orders API" });

    expect(project.slug).toBe("orders-api");
    expect(project.description).toBe("");
    expect(project.settings.defaultExpectedResponseTimeMs).toBe(1000);
    expect(project.settings.defaultExportFormat).toBe("html");
    expect(project.requests).toEqual([]);
    expect(project.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("gives colliding names distinct directories", async () => {
    const first = await service.create({ name: "Orders API" });
    const second = await service.create({ name: "Orders API" });

    expect(first.slug).toBe("orders-api");
    expect(second.slug).toBe("orders-api-2");
    expect(first.id).not.toBe(second.id);
  });

  it("accepts names that slugify to nothing", async () => {
    const project = await service.create({ name: "..." });

    expect(project.name).toBe("...");
    expect(project.slug).toBe("project");
  });
});

describe("list", () => {
  it("returns summaries sorted by most recently updated", async () => {
    await service.create({ name: "First" });
    await service.create({ name: "Second" });
    await service.update("first", { name: "First Updated" });

    const { projects } = await service.list();

    expect(projects.map((p) => p.slug)).toEqual(["first", "second"]);
    expect(projects[0].counts).toEqual({ requests: 0, variables: 0, environments: 0, testCases: 0, stressConfigurations: 0 });
  });
});

describe("update", () => {
  it("renames without moving the project directory", async () => {
    await service.create({ name: "Orders API" });
    const updated = await service.update("orders-api", { name: "Billing API" });

    expect(updated.name).toBe("Billing API");
    expect(updated.slug).toBe("orders-api");

    // The rename is a single JSON write — the directory is untouched.
    expect(await fs.readdir(projectsDir)).toEqual(["orders-api"]);
  });

  it("merges settings rather than replacing them", async () => {
    await service.create({ name: "Orders API" });
    const updated = await service.update("orders-api", {
      settings: { defaultExpectedResponseTimeMs: 250 }
    });

    expect(updated.settings.defaultExpectedResponseTimeMs).toBe(250);
    expect(updated.settings.requestTimeoutMs).toBe(30_000);
    expect(updated.settings.verifyTls).toBe(true);
  });

  it("updates the default export format without disturbing other settings", async () => {
    await service.create({ name: "Orders API" });
    const updated = await service.update("orders-api", {
      settings: { defaultExportFormat: "csv" }
    });

    expect(updated.settings.defaultExportFormat).toBe("csv");
    expect(updated.settings.verifyTls).toBe(true);
  });

  it("advances updatedAt but preserves createdAt", async () => {
    const created = await service.create({ name: "Orders API" });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const updated = await service.update("orders-api", { name: "Renamed" });

    expect(updated.createdAt).toBe(created.createdAt);
    expect(Date.parse(updated.updatedAt)).toBeGreaterThanOrEqual(Date.parse(created.updatedAt));
  });

  it("fails for a project that does not exist", async () => {
    await expect(service.update("missing", { name: "x" })).rejects.toThrow(NotFoundError);
  });
});

describe("delete", () => {
  it("removes the whole project directory", async () => {
    await service.create({ name: "Orders API" });
    await service.delete("orders-api");

    expect(await fs.readdir(projectsDir)).toEqual([]);
    await expect(service.get("orders-api")).rejects.toThrow(NotFoundError);
  });

  it("fails for a project that does not exist", async () => {
    await expect(service.delete("missing")).rejects.toThrow(NotFoundError);
  });

  it("purges the project's SQLite test-run history so no orphaned rows linger", async () => {
    const db = openDatabase(":memory:");
    const testRunRepository = new TestRunRepository(db);
    const serviceWithHistory = new ProjectService(new ProjectRepository(projectsDir), testRunRepository);

    await serviceWithHistory.create({ name: "Orders API" });
    testRunRepository.createRun({ id: "run-1", projectSlug: "orders-api", startedAt: new Date().toISOString() });

    await serviceWithHistory.delete("orders-api");

    expect(testRunRepository.getRun("run-1")).toBeNull();
    db.close();
  });

  it("purges the project's SQLite stress-run history so no orphaned rows linger", async () => {
    const db = openDatabase(":memory:");
    const stressRunRepository = new StressRunRepository(db);
    const serviceWithHistory = new ProjectService(new ProjectRepository(projectsDir), undefined, stressRunRepository);

    await serviceWithHistory.create({ name: "Orders API" });
    stressRunRepository.createRun({
      id: "run-1",
      projectSlug: "orders-api",
      stressConfigId: "cfg-1",
      stressConfigName: "Load test",
      requestId: "req-1",
      pattern: { type: "constant", concurrency: 1, durationSec: 1 },
      startedAt: new Date().toISOString()
    });

    await serviceWithHistory.delete("orders-api");

    expect(stressRunRepository.getRun("run-1")).toBeNull();
    db.close();
  });

  it("purges the project's archived reports directory so no orphaned files linger", async () => {
    const db = openDatabase(":memory:");
    const repository = new ProjectRepository(projectsDir);
    const testRunRepository = new TestRunRepository(db);
    const reportsDir = await makeTempProjectsDir();
    const reportService = new ReportService(repository, testRunRepository, new StressRunRepository(db), reportsDir);
    const serviceWithReports = new ProjectService(repository, testRunRepository, undefined, reportService);

    await serviceWithReports.create({ name: "Orders API" });
    testRunRepository.createRun({ id: "run-1", projectSlug: "orders-api", startedAt: new Date().toISOString() });
    testRunRepository.finishRun("run-1", { finishedAt: new Date().toISOString(), totalCount: 0, passedCount: 0, failedCount: 0 });
    await reportService.archive("orders-api", "test", "run-1", "json");

    expect(await fs.readdir(path.join(reportsDir, "orders-api"))).toHaveLength(1);

    await serviceWithReports.delete("orders-api");

    await expect(fs.readdir(path.join(reportsDir, "orders-api"))).rejects.toThrow();
    await removeTempDir(reportsDir);
    db.close();
  });
});

describe("duplicate", () => {
  it("copies content under a new identity and directory", async () => {
    const original = await service.create({ name: "Orders API", description: "Original" });
    const copy = await service.duplicate("orders-api", {});

    expect(copy.name).toBe("Orders API (copy)");
    expect(copy.slug).toBe("orders-api-copy");
    expect(copy.description).toBe("Original");
    expect(copy.id).not.toBe(original.id);

    // Both exist independently.
    expect((await service.list()).projects).toHaveLength(2);
  });

  it("carries over files written by other phases", async () => {
    await service.create({ name: "Orders API" });
    await fs.writeFile(path.join(projectsDir, "orders-api", "requests.json"), '["placeholder"]');

    const copy = await service.duplicate("orders-api", {});
    const copied = await fs.readFile(path.join(projectsDir, copy.slug, "requests.json"), "utf-8");

    expect(copied).toBe('["placeholder"]');
  });

  it("accepts an explicit name", async () => {
    await service.create({ name: "Orders API" });
    const copy = await service.duplicate("orders-api", { name: "Staging Orders" });

    expect(copy.name).toBe("Staging Orders");
    expect(copy.slug).toBe("staging-orders");
  });

  it("leaves the original untouched", async () => {
    await service.create({ name: "Orders API" });
    await service.duplicate("orders-api", {});

    const original = await service.get("orders-api");
    expect(original.name).toBe("Orders API");
  });
});

describe("export and import", () => {
  it("strips credentials from an export by default", async () => {
    await service.create({ name: "Orders API" });
    const repository = new ProjectRepository(projectsDir);
    const project = await repository.read("orders-api");
    // A captured cookie (Phase 5) is a real credential living in project.json.
    await repository.update({
      ...project,
      cookies: [
        {
          id: crypto.randomUUID(),
          name: "session",
          value: "super-secret-value",
          domain: "example.com",
          path: "/",
          expiresAt: null,
          secure: true,
          httpOnly: true,
          createdAt: project.createdAt,
          updatedAt: project.createdAt
        }
      ]
    });

    const bundle = await service.export("orders-api", false);
    const cookie = bundle.project.cookies[0] as Record<string, unknown>;

    expect(bundle.includesSecrets).toBe(false);
    expect(cookie.value).toBe(REDACTED);
    expect(cookie.name).toBe("session");
    expect(cookie.domain).toBe("example.com");
  });

  it("includes credentials only when explicitly requested", async () => {
    await service.create({ name: "Orders API" });
    const repository = new ProjectRepository(projectsDir);
    const project = await repository.read("orders-api");
    await repository.update({
      ...project,
      cookies: [
        {
          id: crypto.randomUUID(),
          name: "session",
          value: "super-secret-value",
          domain: "example.com",
          path: "/",
          expiresAt: null,
          secure: true,
          httpOnly: true,
          createdAt: project.createdAt,
          updatedAt: project.createdAt
        }
      ]
    });

    const bundle = await service.export("orders-api", true);
    const cookie = bundle.project.cookies[0] as Record<string, unknown>;

    expect(bundle.includesSecrets).toBe(true);
    expect(cookie.value).toBe("super-secret-value");
  });

  it("round-trips a project through export and import", async () => {
    await service.create({ name: "Orders API", description: "Round trip" });
    const bundle = await service.export("orders-api", true);

    const imported = await service.import(bundle);

    expect(imported.name).toBe("Orders API");
    expect(imported.description).toBe("Round trip");
    // Import always creates a distinct project.
    expect(imported.slug).toBe("orders-api-2");
    expect(imported.id).not.toBe(bundle.project.id);
  });

  it("honours a name override on import", async () => {
    await service.create({ name: "Orders API" });
    const bundle = await service.export("orders-api", false);

    const imported = await service.import(bundle, "Imported Orders");

    expect(imported.name).toBe("Imported Orders");
    expect(imported.slug).toBe("imported-orders");
  });

  it("rejects input that is not a Veyra bundle", async () => {
    await expect(service.import({ nope: true })).rejects.toThrow(ValidationError);
    await expect(service.import(null)).rejects.toThrow(ValidationError);
    await expect(service.import("not an object")).rejects.toThrow(ValidationError);
  });

  it("rejects a bundle whose project fails schema validation", async () => {
    const malformed = {
      veyraExportVersion: 1,
      exportedAt: new Date().toISOString(),
      includesSecrets: false,
      project: { schemaVersion: 1, name: "" }
    };

    await expect(service.import(malformed)).rejects.toThrow(ValidationError);
  });
});
