import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AuthenticationService } from "../src/authentication/authentication.service.js";
import { CookieService } from "../src/cookies/cookie.service.js";
import { openDatabase } from "../src/repositories/database.js";
import { ProjectRepository } from "../src/repositories/project.repository.js";
import { TestRunRepository } from "../src/repositories/testRun.repository.js";
import { ExecuteService } from "../src/services/execute.service.js";
import { HttpExecutorService } from "../src/services/httpExecutor.service.js";
import { ProjectService } from "../src/services/project.service.js";
import { RequestService } from "../src/services/request.service.js";
import { TestCaseService } from "../src/services/testCase.service.js";
import { VariableService } from "../src/services/variable.service.js";
import { TestRunnerService } from "../src/testing/testRunner.service.js";
import { NotFoundError } from "../src/utils/errors.js";
import { makeTempProjectsDir, removeTempDir } from "./helpers/tempDir.js";
import { mockAssertionServerHandler } from "./helpers/mockAssertionServer.js";
import { TestServer } from "./helpers/testServer.js";

let projectsDir: string;
let repository: ProjectRepository;
let projectService: ProjectService;
let requestService: RequestService;
let testCaseService: TestCaseService;
let runner: TestRunnerService;
let db: ReturnType<typeof openDatabase>;
let target: TestServer;

beforeEach(async () => {
  projectsDir = await makeTempProjectsDir();
  db = openDatabase(":memory:");
  target = await TestServer.start(mockAssertionServerHandler);

  repository = new ProjectRepository(projectsDir);
  projectService = new ProjectService(repository);
  requestService = new RequestService(repository);
  testCaseService = new TestCaseService(repository);

  const variableService = new VariableService(repository);
  const cookieService = new CookieService(repository);
  const httpExecutorService = new HttpExecutorService();
  const authenticationService = new AuthenticationService(repository, httpExecutorService, variableService, cookieService);
  const executeService = new ExecuteService(repository, httpExecutorService, variableService, authenticationService, cookieService);
  const testRunRepository = new TestRunRepository(db);
  runner = new TestRunnerService(repository, executeService, testRunRepository);

  await projectService.create({ name: "Demo" });
});

afterEach(async () => {
  await removeTempDir(projectsDir);
  await target.close();
  db.close();
});

describe("TestRunnerService.runBatch", () => {
  it("runs a passing test case and persists the result", async () => {
    const request = await requestService.create("demo", { name: "OK", method: "GET", baseUrl: target.url, route: "/ok" } as never);
    const testCase = await testCaseService.create("demo", {
      requestId: request.id,
      name: "Status is 200",
      assertions: [{ id: "a1", type: "status_code_equals", expectedStatusCode: 200 }]
    } as never);

    const run = await runner.runBatch("demo", [testCase.id]);

    expect(run.totalCount).toBe(1);
    expect(run.passedCount).toBe(1);
    expect(run.failedCount).toBe(0);
    expect(run.results[0].passed).toBe(true);
  });

  it("records a failing assertion without throwing", async () => {
    const request = await requestService.create("demo", { name: "NotFound", method: "GET", baseUrl: target.url, route: "/not-found" } as never);
    const testCase = await testCaseService.create("demo", {
      requestId: request.id,
      name: "Status is 200",
      assertions: [{ id: "a1", type: "status_code_equals", expectedStatusCode: 200 }]
    } as never);

    const run = await runner.runBatch("demo", [testCase.id]);

    expect(run.passedCount).toBe(0);
    expect(run.failedCount).toBe(1);
    expect(run.results[0].assertions[0].passed).toBe(false);
  });

  it("dispatches a shared request exactly once for multiple test cases on it", async () => {
    let callCount = 0;
    const countingTarget = await TestServer.start((_req, res) => {
      callCount += 1;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ id: 1 }));
    });

    const request = await requestService.create("demo", {
      name: "Shared",
      method: "GET",
      baseUrl: countingTarget.url,
      route: "/"
    } as never);
    const first = await testCaseService.create("demo", {
      requestId: request.id,
      name: "A",
      assertions: [{ id: "a1", type: "status_code_equals", expectedStatusCode: 200 }]
    } as never);
    const second = await testCaseService.create("demo", {
      requestId: request.id,
      name: "B",
      assertions: [{ id: "a2", type: "body_jsonpath_equals", jsonPath: "$.id", expectedValue: "1" }]
    } as never);

    const run = await runner.runBatch("demo", [first.id, second.id]);

    expect(callCount).toBe(1);
    expect(run.results).toHaveLength(2);
    expect(run.results.every((r) => r.passed)).toBe(true);

    await countingTarget.close();
  });

  it("persists the run so it can be fetched afterward", async () => {
    const request = await requestService.create("demo", { name: "OK", method: "GET", baseUrl: target.url, route: "/ok" } as never);
    const testCase = await testCaseService.create("demo", {
      requestId: request.id,
      name: "Status is 200",
      assertions: [{ id: "a1", type: "status_code_equals", expectedStatusCode: 200 }]
    } as never);

    const run = await runner.runBatch("demo", [testCase.id]);
    const fetched = await runner.getRun("demo", run.id);

    expect(fetched.id).toBe(run.id);
    expect(fetched.results).toHaveLength(1);

    const history = await runner.listRuns("demo");
    expect(history.map((r) => r.id)).toContain(run.id);
  });

  it("fails for a test case id that does not exist", async () => {
    await expect(runner.runBatch("demo", ["00000000-0000-4000-8000-000000000000"])).rejects.toThrow(NotFoundError);
  });

  it("records a failed result rather than erroring the batch when a test case's request was deleted", async () => {
    const request = await requestService.create("demo", { name: "OK", method: "GET", baseUrl: target.url, route: "/ok" } as never);
    const testCase = await testCaseService.create("demo", {
      requestId: request.id,
      name: "Status is 200",
      assertions: [{ id: "a1", type: "status_code_equals", expectedStatusCode: 200 }]
    } as never);
    await requestService.delete("demo", request.id);

    const run = await runner.runBatch("demo", [testCase.id]);

    expect(run.totalCount).toBe(1);
    expect(run.failedCount).toBe(1);
    expect(run.results[0].errorMessage).toContain("was not found");
  });

  it("overrides request body when test case specifies its own body without modifying the base request", async () => {
    let receivedBody = "";
    const echoTarget = await TestServer.start((req, res) => {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
      });
      req.on("end", () => {
        receivedBody = body;
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ received: JSON.parse(body || "{}") }));
      });
    });

    const request = await requestService.create("demo", {
      name: "Create user",
      method: "POST",
      baseUrl: echoTarget.url,
      route: "/users",
      body: { mode: "json", content: JSON.stringify({ name: "Original Base Name" }) }
    } as never);

    const testCase = await testCaseService.create("demo", {
      requestId: request.id,
      name: "Fuzzed User Body",
      mutationType: "overflow_payload",
      body: { mode: "json", content: JSON.stringify({ name: "Mutated Test Case Name", extra: "123" }) },
      assertions: [{ id: "a1", type: "status_code_equals", expectedStatusCode: 200 }]
    } as never);

    const run = await runner.runBatch("demo", [testCase.id]);

    expect(run.passedCount).toBe(1);
    expect(JSON.parse(receivedBody)).toEqual({ name: "Mutated Test Case Name", extra: "123" });

    // Verify the base request in project repository was NEVER modified
    const project = await repository.read("demo");
    const freshRequest = project.requests.find((r) => r.id === request.id)!;
    expect(freshRequest.body).toEqual({ mode: "json", content: JSON.stringify({ name: "Original Base Name" }) });

    // Verify analysis is attached
    expect(run.analysis).toBeDefined();
    expect(run.analysis?.totalCases).toBe(1);
    expect(run.analysis?.resilienceScore).toBe(100);

    await echoTarget.close();
  });

  it("overrides pathParams, queryParams, and headers when executing test cases", async () => {
    let capturedUrl = "";
    let capturedHeaders: Record<string, string | string[] | undefined> = {};

    const echoTarget = await TestServer.start((req, res) => {
      capturedUrl = req.url || "";
      capturedHeaders = req.headers;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    });

    const request = await requestService.create("demo", {
      name: "Get User",
      method: "GET",
      baseUrl: echoTarget.url,
      route: "/users/{id}",
      pathParams: [{ id: "p1", name: "id", value: "1" }],
      queryParams: [{ id: "q1", name: "page", value: "1", enabled: true, required: false, type: "number" }],
      headers: [{ id: "h1", name: "X-Custom", value: "base-value", enabled: true }]
    } as never);

    const testCase = await testCaseService.create("demo", {
      requestId: request.id,
      name: "Mutated Params & Query & Headers",
      pathParams: [{ id: "p1", name: "id", value: "999999999" }],
      queryParams: [{ id: "q1", name: "page", value: "-1", enabled: true, required: false, type: "number" }],
      headers: [
        { id: "h1", name: "X-Custom", value: "mutated-header-value", enabled: true },
        { id: "h2", name: "Cookie", value: "session_id=fuzzed_token; role=admin", enabled: true }
      ],
      assertions: [{ id: "a1", type: "status_code_equals", expectedStatusCode: 200 }]
    } as never);

    const run = await runner.runBatch("demo", [testCase.id]);

    expect(run.passedCount).toBe(1);
    expect(capturedUrl).toContain("/users/999999999");
    expect(capturedUrl).toContain("page=-1");
    expect(capturedHeaders["x-custom"]).toBe("mutated-header-value");
    expect(capturedHeaders["cookie"]).toBe("session_id=fuzzed_token; role=admin");

    await echoTarget.close();
  });
});


