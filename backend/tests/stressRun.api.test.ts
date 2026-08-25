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

async function createStressConfig(pattern: Record<string, unknown>, route = "/ok") {
  const req = await request(app)
    .post("/api/projects/demo/requests")
    .send({ name: "Req", method: "GET", baseUrl: target.url, route });
  const config = await request(app)
    .post("/api/projects/demo/stress-configs")
    .send({ requestId: req.body.id, name: "Load test", pattern });
  return config.body.id as string;
}

async function waitForCompletion(runId: string, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const detail = await request(app).get(`/api/projects/demo/stress-runs/${runId}`);
    if (detail.body.status !== "running") {
      return detail.body;
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`Run ${runId} did not complete within ${timeoutMs}ms`);
}

describe("POST /stress-runs", () => {
  it("starts a run asynchronously and it completes with persisted results", async () => {
    const configId = await createStressConfig({ type: "constant", concurrency: 2, durationSec: 1 });

    const started = await request(app).post("/api/projects/demo/stress-runs").send({ stressConfigId: configId });
    expect(started.status).toBe(202);
    expect(started.body.runId).toBeTruthy();

    const summary = await waitForCompletion(started.body.runId);
    expect(summary.status).toBe("completed");
    expect(summary.totalCount).toBeGreaterThan(0);

    const row = db.prepare("SELECT * FROM stress_runs WHERE id = ?").get(started.body.runId);
    expect(row).toBeTruthy();

    const resultRows = db.prepare("SELECT * FROM stress_results WHERE run_id = ?").all(started.body.runId);
    expect(resultRows.length).toBe(summary.totalCount);
  });

  it("404s for a stress config that does not exist", async () => {
    const response = await request(app)
      .post("/api/projects/demo/stress-runs")
      .send({ stressConfigId: "00000000-0000-4000-8000-000000000000" });
    expect(response.status).toBe(404);
  });
});

describe("POST /stress-runs/:runId/stop", () => {
  it("stops a running load test early", async () => {
    const configId = await createStressConfig({ type: "constant", concurrency: 2, durationSec: 10 });
    const started = await request(app).post("/api/projects/demo/stress-runs").send({ stressConfigId: configId });

    await new Promise((resolve) => setTimeout(resolve, 300));
    const stopResponse = await request(app).post(`/api/projects/demo/stress-runs/${started.body.runId}/stop`);
    expect(stopResponse.status).toBe(200);
    expect(stopResponse.body.stopped).toBe(true);

    const summary = await waitForCompletion(started.body.runId);
    expect(summary.status).toBe("stopped");
  });
});

describe("GET /stress-runs and export", () => {
  it("lists history and exports JSON/CSV results", async () => {
    const configId = await createStressConfig({ type: "constant", concurrency: 1, durationSec: 1 });
    const started = await request(app).post("/api/projects/demo/stress-runs").send({ stressConfigId: configId });
    await waitForCompletion(started.body.runId);

    const history = await request(app).get("/api/projects/demo/stress-runs");
    expect(history.body[0].id).toBe(started.body.runId);

    const json = await request(app).get(`/api/projects/demo/stress-runs/${started.body.runId}/results.json`);
    expect(json.status).toBe(200);
    expect(Array.isArray(json.body)).toBe(true);
    expect(json.body.length).toBeGreaterThan(0);

    const csv = await request(app).get(`/api/projects/demo/stress-runs/${started.body.runId}/results.csv`);
    expect(csv.status).toBe(200);
    expect(csv.text.split("\n")[0]).toBe("sequence,ok,statusCode,timingMs,errorType,errorMessage");
    expect(csv.text.split("\n").length).toBeGreaterThan(1);
  });

  it("404s for a run that does not exist", async () => {
    const response = await request(app).get("/api/projects/demo/stress-runs/00000000-0000-4000-8000-000000000000");
    expect(response.status).toBe(404);
  });
});

describe("GET /stress-runs/trend", () => {
  it("returns chronological run history for a config with a p99Degraded flag", async () => {
    const configId = await createStressConfig({ type: "constant", concurrency: 1, durationSec: 1 });
    const first = await request(app).post("/api/projects/demo/stress-runs").send({ stressConfigId: configId });
    await waitForCompletion(first.body.runId);
    const second = await request(app).post("/api/projects/demo/stress-runs").send({ stressConfigId: configId });
    await waitForCompletion(second.body.runId);

    const trend = await request(app).get(`/api/projects/demo/stress-runs/trend?stressConfigId=${configId}`);
    expect(trend.status).toBe(200);
    expect(trend.body.runs.map((r: { id: string }) => r.id)).toEqual([first.body.runId, second.body.runId]);
    expect(typeof trend.body.p99Degraded).toBe("boolean");
  });

  it("400s without a stressConfigId query parameter", async () => {
    const response = await request(app).get("/api/projects/demo/stress-runs/trend");
    expect(response.status).toBe(400);
  });

  it("404s for a stress config that does not exist", async () => {
    const response = await request(app).get(
      "/api/projects/demo/stress-runs/trend?stressConfigId=00000000-0000-4000-8000-000000000000"
    );
    expect(response.status).toBe(404);
  });
});

describe("GET /stress-runs/:runId/events", () => {
  it("sends a synthetic finished event immediately for an already-completed run", async () => {
    const configId = await createStressConfig({ type: "constant", concurrency: 1, durationSec: 1 });
    const started = await request(app).post("/api/projects/demo/stress-runs").send({ stressConfigId: configId });
    await waitForCompletion(started.body.runId);

    const response = await request(app).get(`/api/projects/demo/stress-runs/${started.body.runId}/events`);
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("text/event-stream");
    expect(response.text).toContain('"type":"finished"');
  });
});
