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
let reportsDir: string;
let db: ReturnType<typeof openDatabase>;
let target: TestServer;

beforeEach(async () => {
  projectsDir = await makeTempProjectsDir();
  reportsDir = await makeTempProjectsDir();
  db = openDatabase(":memory:");
  target = await TestServer.start(mockAssertionServerHandler);
  app = createApp({ projectsDir, db, reportsDir });
  await request(app).post("/api/projects").send({ name: "Demo" });
});

afterEach(async () => {
  await removeTempDir(projectsDir);
  await removeTempDir(reportsDir);
  await target.close();
  db.close();
});

async function runTestCase(): Promise<string> {
  const req = await request(app)
    .post("/api/projects/demo/requests")
    .send({ name: "Req", method: "GET", baseUrl: target.url, route: "/not-found" });
  const testCase = await request(app)
    .post("/api/projects/demo/test-cases")
    .send({
      requestId: req.body.id,
      name: "Status is 200",
      assertions: [{ id: "a1", type: "status_code_equals", expectedStatusCode: 200 }]
    });
  const run = await request(app).post("/api/projects/demo/test-runs").send({ testCaseIds: [testCase.body.id] });
  return run.body.id as string;
}

async function runStressTest(): Promise<string> {
  const req = await request(app)
    .post("/api/projects/demo/requests")
    .send({ name: "Req", method: "GET", baseUrl: target.url, route: "/ok" });
  const config = await request(app)
    .post("/api/projects/demo/stress-configs")
    .send({ requestId: req.body.id, name: "Load test", pattern: { type: "constant", concurrency: 1, durationSec: 1 } });
  const started = await request(app).post("/api/projects/demo/stress-runs").send({ stressConfigId: config.body.id });

  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    const detail = await request(app).get(`/api/projects/demo/stress-runs/${started.body.runId}`);
    if (detail.body.status !== "running") break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return started.body.runId as string;
}

describe("GET /reports/:runType/:runId (view)", () => {
  it("renders an HTML test report inline", async () => {
    const runId = await runTestCase();
    const response = await request(app).get(`/api/projects/demo/reports/test/${runId}?format=html`);
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("text/html");
    expect(response.headers["content-disposition"]).toBeUndefined();
    expect(response.text).toContain("Test Run Report");
  });

  it("downloads a JUnit XML test report as an attachment", async () => {
    const runId = await runTestCase();
    const response = await request(app).get(`/api/projects/demo/reports/test/${runId}?format=junit`);
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("application/xml");
    expect(response.headers["content-disposition"]).toContain("attachment");
    expect(response.text).toContain("<testsuite");
  });

  it("downloads a CSV stress report", async () => {
    const runId = await runStressTest();
    const response = await request(app).get(`/api/projects/demo/reports/stress/${runId}?format=csv`);
    expect(response.status).toBe(200);
    expect(response.text.split("\n")[0]).toBe("sequence,ok,statusCode,timingMs,errorType,errorMessage");
  });

  it("embeds every raw result row in a stress run's JSON report, not just the run summary", async () => {
    const runId = await runStressTest();
    const response = await request(app).get(`/api/projects/demo/reports/stress/${runId}?format=json`);
    expect(response.status).toBe(200);
    const body = JSON.parse(response.text);
    expect(body.results.length).toBe(body.run.totalCount);
    expect(body.results.length).toBeGreaterThan(0);
  });

  it("rejects JUnit export for a stress run with 400", async () => {
    const runId = await runStressTest();
    const response = await request(app).get(`/api/projects/demo/reports/stress/${runId}?format=junit`);
    expect(response.status).toBe(400);
  });

  it("rejects a missing/invalid format with 400", async () => {
    const runId = await runTestCase();
    const response = await request(app).get(`/api/projects/demo/reports/test/${runId}`);
    expect(response.status).toBe(400);
  });

  it("404s for a run that does not exist", async () => {
    const response = await request(app).get(
      "/api/projects/demo/reports/test/00000000-0000-4000-8000-000000000000?format=json"
    );
    expect(response.status).toBe(404);
  });
});

describe("POST /reports (archive) and GET /reports (list)", () => {
  it("archives a report to disk and lists it back", async () => {
    const runId = await runTestCase();

    const archived = await request(app).post("/api/projects/demo/reports").send({ runType: "test", runId, format: "html" });
    expect(archived.status).toBe(201);
    expect(archived.body.filename).toMatch(/^test-.*\.html$/);

    const list = await request(app).get("/api/projects/demo/reports");
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].filename).toBe(archived.body.filename);
  });

  it("downloads an archived report by filename", async () => {
    const runId = await runTestCase();
    const archived = await request(app).post("/api/projects/demo/reports").send({ runType: "test", runId, format: "json" });

    const download = await request(app).get(`/api/projects/demo/reports/archive/${archived.body.filename}`);
    expect(download.status).toBe(200);
    expect(download.headers["content-type"]).toContain("application/json");
    expect(JSON.parse(download.text).run.id).toBe(runId);
  });

  it("rejects a filename that doesn't match the archive naming pattern with 400", async () => {
    const response = await request(app).get("/api/projects/demo/reports/archive/not-a-real-report.html");
    expect(response.status).toBe(400);
  });

  it("404s downloading an archived report that was never written", async () => {
    const response = await request(app).get("/api/projects/demo/reports/archive/test-00000000-0000-4000-8000-000000000000-123.html");
    expect(response.status).toBe(404);
  });
});
