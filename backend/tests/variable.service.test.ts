import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ProjectRepository } from "../src/repositories/project.repository.js";
import { ProjectService } from "../src/services/project.service.js";
import { VariableService } from "../src/services/variable.service.js";
import { EnvironmentService } from "../src/services/environment.service.js";
import { NotFoundError, ValidationError } from "../src/utils/errors.js";
import { makeTempProjectsDir, removeTempDir } from "./helpers/tempDir.js";

let projectsDir: string;
let repository: ProjectRepository;
let projectService: ProjectService;
let variableService: VariableService;
let environmentService: EnvironmentService;

beforeEach(async () => {
  projectsDir = await makeTempProjectsDir();
  repository = new ProjectRepository(projectsDir);
  projectService = new ProjectService(repository);
  variableService = new VariableService(repository);
  environmentService = new EnvironmentService(repository);
  await projectService.create({ name: "Demo" });
});

afterEach(async () => {
  await removeTempDir(projectsDir);
});

describe("VariableService.create", () => {
  it("creates a list-type variable", async () => {
    const variable = await variableService.create("demo", {
      name: "USERNAME",
      source: { type: "list", values: ["alex", "sam"] },
      environmentOverrides: {}
    });

    expect(variable.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(variable.source).toEqual({ type: "list", values: ["alex", "sam"] });
  });

  it("creates a random-type variable", async () => {
    const variable = await variableService.create("demo", {
      name: "REQUEST_ID",
      source: { type: "random", generator: "uuid", config: {} },
      environmentOverrides: {}
    });

    expect(variable.source).toEqual({ type: "random", generator: "uuid", config: {} });
  });

  it("rejects a name that isn't a valid identifier", async () => {
    await expect(
      variableService.create("demo", {
        name: "not a valid name!",
        source: { type: "list", values: [] },
        environmentOverrides: {}
      })
    ).rejects.toThrow();
  });

  it("persists the variable inside the project container", async () => {
    await variableService.create("demo", {
      name: "USERNAME",
      source: { type: "list", values: ["alex"] },
      environmentOverrides: {}
    });

    const project = await repository.read("demo");
    expect(project.variables).toHaveLength(1);
  });
});

describe("VariableService.update", () => {
  it("merges only the supplied fields", async () => {
    const created = await variableService.create("demo", {
      name: "USERNAME",
      source: { type: "list", values: ["alex"] },
      environmentOverrides: {}
    });

    const updated = await variableService.update("demo", created.id, {
      source: { type: "list", values: ["alex", "sam"] }
    });

    expect(updated.name).toBe("USERNAME");
    expect(updated.source).toEqual({ type: "list", values: ["alex", "sam"] });
  });

  it("fails for a variable that does not exist", async () => {
    await expect(
      variableService.update("demo", "missing-id", { source: { type: "list", values: [] } })
    ).rejects.toThrow(NotFoundError);
  });
});

describe("VariableService.delete", () => {
  it("removes the variable", async () => {
    const created = await variableService.create("demo", {
      name: "USERNAME",
      source: { type: "list", values: ["alex"] },
      environmentOverrides: {}
    });
    await variableService.delete("demo", created.id);

    expect(await variableService.list("demo")).toEqual([]);
  });
});

describe("VariableService.upsertByName", () => {
  it("creates a new variable when none exists with that name", async () => {
    const variable = await variableService.upsertByName("demo", "ACCESS_TOKEN", "abc123");

    expect(variable.name).toBe("ACCESS_TOKEN");
    expect(variable.source).toEqual({ type: "list", values: ["abc123"] });
  });

  it("overwrites an existing variable's pool with a single extracted value", async () => {
    await variableService.create("demo", {
      name: "ACCESS_TOKEN",
      source: { type: "list", values: ["old-value"] },
      environmentOverrides: {}
    });

    const updated = await variableService.upsertByName("demo", "ACCESS_TOKEN", "new-value");

    expect(updated.source).toEqual({ type: "list", values: ["new-value"] });
    expect(await variableService.list("demo")).toHaveLength(1);
  });

  it("converts a random-type variable into a list on extraction", async () => {
    await variableService.create("demo", {
      name: "REQUEST_ID",
      source: { type: "random", generator: "uuid", config: {} },
      environmentOverrides: {}
    });

    const updated = await variableService.upsertByName("demo", "REQUEST_ID", "extracted-value");

    expect(updated.source).toEqual({ type: "list", values: ["extracted-value"] });
  });
});

describe("EnvironmentService", () => {
  it("creates and lists environments", async () => {
    await environmentService.create("demo", { name: "Development" });
    expect(await environmentService.list("demo")).toHaveLength(1);
  });

  it("renames an environment", async () => {
    const env = await environmentService.create("demo", { name: "Development" });
    const renamed = await environmentService.rename("demo", env.id, { name: "Dev" });
    expect(renamed.name).toBe("Dev");
  });

  it("removes override values and clears the active environment on delete", async () => {
    const env = await environmentService.create("demo", { name: "Staging" });
    const variable = await variableService.create("demo", {
      name: "BASE_URL",
      source: { type: "list", values: ["https://default.example.com"] },
      environmentOverrides: { [env.id]: ["https://staging.example.com"] }
    });
    await projectService.update("demo", { activeEnvironmentId: env.id });

    await environmentService.delete("demo", env.id);

    const project = await repository.read("demo");
    expect(project.activeEnvironmentId).toBeNull();
    const survivingVariable = project.variables.find((v) => v.id === variable.id)!;
    expect(survivingVariable.environmentOverrides[env.id]).toBeUndefined();
  });

  it("fails to rename or delete an environment that does not exist", async () => {
    await expect(environmentService.rename("demo", "missing", { name: "x" })).rejects.toThrow(NotFoundError);
    await expect(environmentService.delete("demo", "missing")).rejects.toThrow(NotFoundError);
  });
});

describe("ProjectService.update — activeEnvironmentId", () => {
  it("rejects setting the active environment to one that does not exist", async () => {
    await expect(projectService.update("demo", { activeEnvironmentId: crypto.randomUUID() })).rejects.toThrow(
      ValidationError
    );
  });

  it("accepts clearing the active environment with null", async () => {
    const env = await environmentService.create("demo", { name: "Development" });
    await projectService.update("demo", { activeEnvironmentId: env.id });

    const cleared = await projectService.update("demo", { activeEnvironmentId: null });
    expect(cleared.activeEnvironmentId).toBeNull();
  });
});
