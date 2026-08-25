import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { createApp } from "../src/main/app.js";
import { openDatabase } from "../src/repositories/database.js";
import { makeTempProjectsDir, removeTempDir } from "./helpers/tempDir.js";
import { mockAssertionServerHandler } from "./helpers/mockAssertionServer.js";
import { TestServer } from "./helpers/testServer.js";

let app: Express;
let projectsDir: string;
let db: ReturnType<typeof openDatabase>;
let target: TestServer;

beforeEach(async () => {
  projectsDir = await makeTempProjectsDir();
  db = openDatabase(":memory:");
  target = await TestServer.start(mockAssertionServerHandler);
  app = createApp({ projectsDir, db });
  await request(app).post("/api/projects").send({ name: "Demo" });
});

afterEach(async () => {
  await removeTempDir(projectsDir);
  await target.close();
  db.close();
});

async function createTestCase(status = "/ok") {
  const req = await request(app)
    .post("/api/projects/demo/requests")
    .send({ name: "Req", method: "GET", baseUrl: target.url, route: status });
  const testCase = await request(app)
    .post("/api/projects/demo/test-cases")
    .send({
      requestId: req.body.id,
      name: "Status is 200",
      assertions: [{ id: "a1", type: "status_code_equals", expectedStatusCode: 200 }]
    });
  return testCase.body.id as string;
}

describe("POST /test-runs", () => {
  it("runs a batch and returns pass/fail counts", async () => {
    const passingId = await createTestCase("/ok");
    const failingId = await createTestCase("/not-found");

    const response = await request(app).post("/api/projects/demo/test-runs").send({ testCaseIds: [passingId, failingId] });

    expect(response.status).toBe(201);
    expect(response.body.totalCount).toBe(2);
    expect(response.body.passedCount).toBe(1);
    expect(response.body.failedCount).toBe(1);
    expect(response.body.results).toHaveLength(2);
  });

  it("persists the run so a direct SQLite query finds it", async () => {
    const id = await createTestCase("/ok");
    const runResponse = await request(app).post("/api/projects/demo/test-runs").send({ testCaseIds: [id] });

    const row = db.prepare("SELECT * FROM test_runs WHERE id = ?").get(runResponse.body.id);
    expect(row).toBeTruthy();
  });

  it("rejects an empty selection with 400", async () => {
    const response = await request(app).post("/api/projects/demo/test-runs").send({ testCaseIds: [] });
    expect(response.status).toBe(400);
  });

  it("returns a failed result rather than 500 when a test case's request is missing", async () => {
    const req = await request(app)
      .post("/api/projects/demo/requests")
      .send({ name: "Req", method: "GET", baseUrl: target.url, route: "/ok" });
    const testCase = await request(app)
      .post("/api/projects/demo/test-cases")
      .send({ requestId: req.body.id, name: "x", assertions: [{ id: "a1", type: "status_code_equals", expectedStatusCode: 200 }] });
    await request(app).delete(`/api/projects/demo/requests/${req.body.id}`);

    const response = await request(app).post("/api/projects/demo/test-runs").send({ testCaseIds: [testCase.body.id] });

    expect(response.status).toBe(201);
    expect(response.body.failedCount).toBe(1);
  });
});

describe("GET /test-runs", () => {
  it("lists run history, most recent first", async () => {
    const id = await createTestCase("/ok");
    const first = await request(app).post("/api/projects/demo/test-runs").send({ testCaseIds: [id] });
    const second = await request(app).post("/api/projects/demo/test-runs").send({ testCaseIds: [id] });

    const history = await request(app).get("/api/projects/demo/test-runs");
    expect(history.body[0].id).toBe(second.body.id);
    expect(history.body[1].id).toBe(first.body.id);
  });
});

describe("GET /test-runs/:runId", () => {
  it("returns full detail including per-assertion results", async () => {
    const id = await createTestCase("/ok");
    const run = await request(app).post("/api/projects/demo/test-runs").send({ testCaseIds: [id] });

    const detail = await request(app).get(`/api/projects/demo/test-runs/${run.body.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.results[0].assertions[0].passed).toBe(true);
  });

  it("404s for a run that does not exist", async () => {
    const response = await request(app).get("/api/projects/demo/test-runs/00000000-0000-4000-8000-000000000000");
    expect(response.status).toBe(404);
  });
});
