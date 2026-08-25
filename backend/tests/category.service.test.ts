import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CategoryService } from "../src/services/category.service.js";
import { ProjectService } from "../src/services/project.service.js";
import { ProjectRepository } from "../src/repositories/project.repository.js";
import { TestRunRepository } from "../src/repositories/testRun.repository.js";
import { openDatabase } from "../src/repositories/database.js";
import { makeTempProjectsDir, removeTempDir } from "./helpers/tempDir.js";

describe("CategoryService", () => {
  let projectsDir: string;
  let db: ReturnType<typeof openDatabase>;
  let repository: ProjectRepository;
  let testRunRepository: TestRunRepository;
  let projectService: ProjectService;
  let service: CategoryService;

  beforeEach(async () => {
    projectsDir = await makeTempProjectsDir();
    db = openDatabase(":memory:");
    repository = new ProjectRepository(projectsDir);
    testRunRepository = new TestRunRepository(db);
    projectService = new ProjectService(repository);
    service = new CategoryService(repository, testRunRepository);
    await projectService.create({ name: "Demo" });
  });

  afterEach(async () => {
    await removeTempDir(projectsDir);
    db.close();
  });

  it("creates a top-level category and sets order", async () => {
    const cat = await service.create("demo", { name: "Users", description: "User management" });
    expect(cat.name).toBe("Users");
    expect(cat.description).toBe("User management");
    expect(cat.parentId).toBeNull();
    expect(cat.order).toBe(0);

    const list = await service.list("demo");
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe(cat.id);
  });

  it("creates nested sub-categories with valid parentId", async () => {
    const parent = await service.create("demo", { name: "Users" });
    const child = await service.create("demo", { name: "Authentication", parentId: parent.id });

    expect(child.parentId).toBe(parent.id);

    const list = await service.list("demo");
    expect(list).toHaveLength(2);
  });

  it("rejects cyclic parent nesting", async () => {
    const catA = await service.create("demo", { name: "Category A" });
    const catB = await service.create("demo", { name: "Category B", parentId: catA.id });

    await expect(service.update("demo", catA.id, { parentId: catB.id })).rejects.toThrow(
      /Cyclic category nesting/
    );
  });

  it("duplicates a category and clones associated requests and test cases", async () => {
    const parent = await service.create("demo", { name: "Orders" });

    // Add a request and test case with valid UUIDs
    const reqId = randomUUID();
    const tcId = randomUUID();
    const project = await repository.read("demo");
    project.requests.push({
      id: reqId,
      categoryId: parent.id,
      name: "Create Order",
      description: "",
      method: "POST",
      baseUrl: "https://api.example.com",
      route: "/orders",
      headers: [],
      queryParams: [],
      pathParams: [],
      body: { mode: "none" },
      validResponseExample: null,
      extractionRules: [],
      expectedResponseTimeMs: 1000,
      computationalPower: "mid",
      destructiveness: "safe",
      verifyTls: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    project.testCases.push({
      id: tcId,
      requestId: reqId,
      name: "Status is 201",
      description: "",
      source: "manual",
      mutationType: "none",
      enabled: true,
      assertions: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    await repository.update(project);

    const duplicated = await service.duplicate("demo", parent.id, { includeRequests: true });
    expect(duplicated.category.name).toBe("Orders (Copy)");
    expect(duplicated.clonedRequestsCount).toBe(1);

    const updatedProject = await repository.read("demo");
    expect(updatedProject.categories).toHaveLength(2);
    expect(updatedProject.requests).toHaveLength(2);
    expect(updatedProject.testCases).toHaveLength(2);
  });

  it("reorders categories according to specified ID sequence", async () => {
    const cat1 = await service.create("demo", { name: "Cat 1" });
    const cat2 = await service.create("demo", { name: "Cat 2" });
    const cat3 = await service.create("demo", { name: "Cat 3" });

    const reordered = await service.reorder("demo", { categoryIds: [cat3.id, cat1.id, cat2.id] });
    expect(reordered[0].id).toBe(cat3.id);
    expect(reordered[1].id).toBe(cat1.id);
    expect(reordered[2].id).toBe(cat2.id);
  });

  it("assigns requests to a category or unassigns them", async () => {
    const cat = await service.create("demo", { name: "Checkout" });

    const reqId = randomUUID();
    const project = await repository.read("demo");
    project.requests.push({
      id: reqId,
      categoryId: null,
      name: "Get Cart",
      description: "",
      method: "GET",
      baseUrl: "https://api.example.com",
      route: "/cart",
      headers: [],
      queryParams: [],
      pathParams: [],
      body: { mode: "none" },
      validResponseExample: null,
      extractionRules: [],
      expectedResponseTimeMs: 1000,
      computationalPower: "mid",
      destructiveness: "safe",
      verifyTls: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    await repository.update(project);

    const assignResult = await service.assignRequests("demo", cat.id, { requestIds: [reqId] });
    expect(assignResult.updatedCount).toBe(1);

    const updatedProject = await repository.read("demo");
    expect(updatedProject.requests[0].categoryId).toBe(cat.id);
  });

  it("computes stats across categories including execution rate and average latency", async () => {
    const cat = await service.create("demo", { name: "Payments" });

    const reqId = randomUUID();
    const tcId = randomUUID();
    const project = await repository.read("demo");
    project.requests.push({
      id: reqId,
      categoryId: cat.id,
      name: "Process Payment",
      description: "",
      method: "POST",
      baseUrl: "https://api.example.com",
      route: "/pay",
      headers: [],
      queryParams: [],
      pathParams: [],
      body: { mode: "none" },
      validResponseExample: null,
      extractionRules: [],
      expectedResponseTimeMs: 1000,
      computationalPower: "mid",
      destructiveness: "safe",
      verifyTls: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    project.testCases.push({
      id: tcId,
      requestId: reqId,
      name: "Payment Success",
      description: "",
      source: "manual",
      mutationType: "none",
      enabled: true,
      assertions: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    await repository.update(project);

    const runId = randomUUID();
    testRunRepository.createRun({
      id: runId,
      projectSlug: "demo",
      startedAt: "2026-08-25T12:00:00.000Z"
    });
    testRunRepository.addResult({
      id: randomUUID(),
      runId,
      testCaseId: tcId,
      requestId: reqId,
      testCaseName: "Payment Success",
      passed: true,
      statusCode: 200,
      timingMs: 40,
      errorMessage: null,
      assertions: [],
      tlsVerified: true,
      createdAt: "2026-08-25T12:00:01.000Z"
    });
    testRunRepository.finishRun(runId, {
      finishedAt: "2026-08-25T12:00:01.000Z",
      totalCount: 1,
      passedCount: 1,
      failedCount: 0
    });

    const stats = await service.getCategoryStats("demo");
    expect(stats[cat.id]).toBeDefined();
    expect(stats[cat.id].requestCount).toBe(1);
    expect(stats[cat.id].testCount).toBe(1);
    expect(stats[cat.id].successRate).toBe(100);
    expect(stats[cat.id].avgResponseTimeMs).toBe(40);
  });
});
