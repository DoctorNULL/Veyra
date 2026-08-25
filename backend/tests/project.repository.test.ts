import fs from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ProjectRepository } from "../src/repositories/project.repository.js";
import { ProjectService } from "../src/services/project.service.js";
import { NotFoundError, ValidationError } from "../src/utils/errors.js";
import { makeTempProjectsDir, removeTempDir } from "./helpers/tempDir.js";

let projectsDir: string;
let repository: ProjectRepository;
let service: ProjectService;

beforeEach(async () => {
  projectsDir = await makeTempProjectsDir();
  repository = new ProjectRepository(projectsDir);
  service = new ProjectService(repository);
});

afterEach(async () => {
  await removeTempDir(projectsDir);
});

describe("ProjectRepository storage layout", () => {
  it("stores each project as project.json inside its own directory", async () => {
    const project = await service.create({ name: "Orders API" });

    const file = path.join(projectsDir, "orders-api", "project.json");
    const contents = JSON.parse(await fs.readFile(file, "utf-8"));

    expect(contents.name).toBe("Orders API");
    expect(contents.slug).toBe("orders-api");
    expect(contents.schemaVersion).toBe(1);
  });

  it("writes human-readable, newline-terminated JSON", async () => {
    await service.create({ name: "Orders API" });
    const raw = await fs.readFile(path.join(projectsDir, "orders-api", "project.json"), "utf-8");

    expect(raw).toContain("\n  ");
    expect(raw.endsWith("\n")).toBe(true);
  });

  it("leaves no temporary files behind after a write", async () => {
    await service.create({ name: "Orders API" });
    const entries = await fs.readdir(path.join(projectsDir, "orders-api"));

    expect(entries).toEqual(["project.json"]);
  });
});

describe("ProjectRepository path safety", () => {
  it("rejects traversal attempts in read", async () => {
    await expect(repository.read("../escape")).rejects.toThrow(ValidationError);
    await expect(repository.read("..")).rejects.toThrow(ValidationError);
  });

  it("rejects traversal attempts in delete without touching the filesystem", async () => {
    const outsideDir = await makeTempProjectsDir();
    const canary = path.join(outsideDir, "canary.txt");
    await fs.writeFile(canary, "must survive");

    const relative = path.relative(projectsDir, outsideDir).split(path.sep).join("/");
    await expect(repository.delete(relative)).rejects.toThrow(ValidationError);

    // The file outside the projects directory is untouched.
    await expect(fs.readFile(canary, "utf-8")).resolves.toBe("must survive");
    await removeTempDir(outsideDir);
  });

  it("ignores directories that are not valid project slugs when listing", async () => {
    await service.create({ name: "Real Project" });
    await fs.mkdir(path.join(projectsDir, "Not A Slug"));
    await fs.mkdir(path.join(projectsDir, ".hidden"));

    expect(await repository.listSlugs()).toEqual(["real-project"]);
  });
});

describe("ProjectRepository resilience", () => {
  it("reports a corrupted project instead of throwing during listing", async () => {
    await service.create({ name: "Good Project" });
    await fs.mkdir(path.join(projectsDir, "broken-project"));
    await fs.writeFile(path.join(projectsDir, "broken-project", "project.json"), "{not json");

    const { projects, failed } = await repository.readAll();

    expect(projects.map((p) => p.slug)).toEqual(["good-project"]);
    expect(failed).toHaveLength(1);
    expect(failed[0].slug).toBe("broken-project");
  });

  it("raises NotFound for a well-formed slug that does not exist", async () => {
    await expect(repository.read("missing-project")).rejects.toThrow(NotFoundError);
  });

  it("treats the directory name as the source of truth for slug", async () => {
    await service.create({ name: "Orders API" });
    const file = path.join(projectsDir, "orders-api", "project.json");
    const contents = JSON.parse(await fs.readFile(file, "utf-8"));

    // Simulate a hand-copied directory whose json still names the original.
    contents.slug = "some-other-slug";
    await fs.writeFile(file, JSON.stringify(contents));

    expect((await repository.read("orders-api")).slug).toBe("orders-api");
  });
});
