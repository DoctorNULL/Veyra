import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ProjectRepository } from "../src/repositories/project.repository.js";
import { ProjectService } from "../src/services/project.service.js";
import { RequestService } from "../src/services/request.service.js";
import { CategoryService } from "../src/services/category.service.js";
import { NotFoundError } from "../src/utils/errors.js";
import { makeTempProjectsDir, removeTempDir } from "./helpers/tempDir.js";

let projectsDir: string;
let repository: ProjectRepository;
let projectService: ProjectService;
let requestService: RequestService;
let categoryService: CategoryService;

beforeEach(async () => {
  projectsDir = await makeTempProjectsDir();
  repository = new ProjectRepository(projectsDir);
  projectService = new ProjectService(repository);
  requestService = new RequestService(repository);
  categoryService = new CategoryService(repository);
  await projectService.create({ name: "Demo" });
});

afterEach(async () => {
  await removeTempDir(projectsDir);
});

describe("RequestService.create", () => {
  it("applies defaults for everything but name and method", async () => {
    const request = await requestService.create("demo", { name: "Get Users", method: "GET" });

    expect(request.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(request.categoryId).toBeNull();
    expect(request.headers).toEqual([]);
    expect(request.body).toEqual({ mode: "none" });
    expect(request.expectedResponseTimeMs).toBe(1000);
    expect(request.computationalPower).toBe("mid");
    expect(request.destructiveness).toBe("safe");
  });

  it("persists the request inside the project container", async () => {
    await requestService.create("demo", { name: "Get Users", method: "GET" });

    const project = await repository.read("demo");
    expect(project.requests).toHaveLength(1);
    expect(project.requests[0].name).toBe("Get Users");
  });

  it("rejects a missing name", async () => {
    await expect(requestService.create("demo", { method: "GET" } as never)).rejects.toThrow();
  });
});

describe("RequestService.update", () => {
  it("merges only the supplied fields", async () => {
    const created = await requestService.create("demo", {
      name: "Get Users",
      method: "GET",
      description: "original"
    });

    const updated = await requestService.update("demo", created.id, { name: "List Users" });

    expect(updated.name).toBe("List Users");
    expect(updated.description).toBe("original");
    expect(updated.method).toBe("GET");
  });

  it("advances updatedAt", async () => {
    const created = await requestService.create("demo", { name: "Get Users", method: "GET" });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const updated = await requestService.update("demo", created.id, { name: "Renamed" });

    expect(Date.parse(updated.updatedAt)).toBeGreaterThan(Date.parse(created.updatedAt));
  });

  it("fails for a request that does not exist", async () => {
    await expect(requestService.update("demo", "missing-id", { name: "x" })).rejects.toThrow(NotFoundError);
  });
});

describe("RequestService.delete", () => {
  it("removes the request from the project", async () => {
    const created = await requestService.create("demo", { name: "Get Users", method: "GET" });
    await requestService.delete("demo", created.id);

    expect(await requestService.list("demo")).toEqual([]);
  });

  it("fails for a request that does not exist", async () => {
    await expect(requestService.delete("demo", "missing-id")).rejects.toThrow(NotFoundError);
  });
});

describe("RequestService.duplicate", () => {
  it("copies the request under a new id with a suffixed name", async () => {
    const created = await requestService.create("demo", { name: "Get Users", method: "GET" });
    const copy = await requestService.duplicate("demo", created.id);

    expect(copy.id).not.toBe(created.id);
    expect(copy.name).toBe("Get Users (copy)");
    expect(await requestService.list("demo")).toHaveLength(2);
  });
});

describe("CategoryService", () => {
  it("creates and lists categories", async () => {
    await categoryService.create("demo", { name: "Users" });
    const categories = await categoryService.list("demo");

    expect(categories).toHaveLength(1);
    expect(categories[0].name).toBe("Users");
  });

  it("renames a category", async () => {
    const category = await categoryService.create("demo", { name: "Users" });
    const renamed = await categoryService.rename("demo", category.id, { name: "Accounts" });

    expect(renamed.name).toBe("Accounts");
  });

  it("un-categorizes requests when their category is deleted, rather than deleting them", async () => {
    const category = await categoryService.create("demo", { name: "Users" });
    const request = await requestService.create("demo", {
      name: "Get Users",
      method: "GET",
      categoryId: category.id
    });

    await categoryService.delete("demo", category.id);

    const survived = await requestService.get("demo", request.id);
    expect(survived.categoryId).toBeNull();
    expect(await categoryService.list("demo")).toEqual([]);
  });

  it("fails to rename or delete a category that does not exist", async () => {
    await expect(categoryService.rename("demo", "missing", { name: "x" })).rejects.toThrow(NotFoundError);
    await expect(categoryService.delete("demo", "missing")).rejects.toThrow(NotFoundError);
  });
});
