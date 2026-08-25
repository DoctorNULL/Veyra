import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ProjectRepository } from "../src/repositories/project.repository.js";
import { ProjectService } from "../src/services/project.service.js";
import { RequestService } from "../src/services/request.service.js";
import { TestCaseService } from "../src/services/testCase.service.js";
import { NotFoundError, ValidationError } from "../src/utils/errors.js";
import { makeTempProjectsDir, removeTempDir } from "./helpers/tempDir.js";

let projectsDir: string;
let repository: ProjectRepository;
let projectService: ProjectService;
let requestService: RequestService;
let testCaseService: TestCaseService;
let requestId: string;

beforeEach(async () => {
  projectsDir = await makeTempProjectsDir();
  repository = new ProjectRepository(projectsDir);
  projectService = new ProjectService(repository);
  requestService = new RequestService(repository);
  testCaseService = new TestCaseService(repository);
  await projectService.create({ name: "Demo" });
  const request = await requestService.create("demo", { name: "Get widget", method: "GET" });
  requestId = request.id;
});

afterEach(async () => {
  await removeTempDir(projectsDir);
});

describe("TestCaseService.create", () => {
  it("creates a manual test case", async () => {
    const testCase = await testCaseService.create("demo", {
      requestId,
      name: "Status is 200",
      source: "manual",
      enabled: true,
      assertions: [{ id: "a1", type: "status_code_equals", expectedStatusCode: 200 }]
    });

    expect(testCase.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(testCase.assertions).toHaveLength(1);
  });

  it("rejects a requestId that does not exist", async () => {
    await expect(
      testCaseService.create("demo", { requestId: "00000000-0000-4000-8000-000000000000", name: "x" })
    ).rejects.toThrow(ValidationError);
  });

  it("persists the test case inside the project container", async () => {
    await testCaseService.create("demo", { requestId, name: "Status is 200" });
    const project = await repository.read("demo");
    expect(project.testCases).toHaveLength(1);
  });
});

describe("TestCaseService.list", () => {
  it("filters by requestId when supplied", async () => {
    const other = await requestService.create("demo", { name: "Other", method: "GET" });
    await testCaseService.create("demo", { requestId, name: "A" });
    await testCaseService.create("demo", { requestId: other.id, name: "B" });

    expect(await testCaseService.list("demo", requestId)).toHaveLength(1);
    expect(await testCaseService.list("demo")).toHaveLength(2);
  });
});

describe("TestCaseService.generateForRequest", () => {
  it("returns [] when the request has no valid response example", async () => {
    expect(await testCaseService.generateForRequest("demo", requestId)).toEqual([]);
  });

  it("generates and persists test cases from the example", async () => {
    await requestService.update("demo", requestId, {
      validResponseExample: { expectedStatusCode: 200, expectedContentType: "application/json", body: "{}" }
    });

    const created = await testCaseService.generateForRequest("demo", requestId);
    expect(created).toHaveLength(1);
    expect(created[0].source).toBe("generated");

    const project = await repository.read("demo");
    expect(project.testCases).toHaveLength(1);
  });

  it("fails for a request that does not exist", async () => {
    await expect(testCaseService.generateForRequest("demo", "00000000-0000-4000-8000-000000000000")).rejects.toThrow(
      NotFoundError
    );
  });
});

describe("TestCaseService.update", () => {
  it("merges only the supplied fields", async () => {
    const created = await testCaseService.create("demo", { requestId, name: "A", enabled: true });
    const updated = await testCaseService.update("demo", created.id, { enabled: false });

    expect(updated.name).toBe("A");
    expect(updated.enabled).toBe(false);
  });

  it("fails for a test case that does not exist", async () => {
    await expect(testCaseService.update("demo", "missing-id", { enabled: false })).rejects.toThrow(NotFoundError);
  });
});

describe("TestCaseService.delete", () => {
  it("removes the test case", async () => {
    const created = await testCaseService.create("demo", { requestId, name: "A" });
    await testCaseService.delete("demo", created.id);
    expect(await testCaseService.list("demo")).toEqual([]);
  });

  it("fails for a test case that does not exist", async () => {
    await expect(testCaseService.delete("demo", "missing-id")).rejects.toThrow(NotFoundError);
  });
});
