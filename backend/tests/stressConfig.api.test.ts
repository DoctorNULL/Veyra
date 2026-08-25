import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { createApp } from "../src/main/app.js";
import { makeTempProjectsDir, removeTempDir } from "./helpers/tempDir.js";

let app: Express;
let projectsDir: string;
let requestId: string;

beforeEach(async () => {
  projectsDir = await makeTempProjectsDir();
  app = createApp({ projectsDir });
  await request(app).post("/api/projects").send({ name: "Demo" });
  const created = await request(app)
    .post("/api/projects/demo/requests")
    .send({ name: "Get widget", method: "GET", baseUrl: "http://example.test", route: "/widget" });
  requestId = created.body.id;
});

afterEach(async () => {
  await removeTempDir(projectsDir);
});

describe("stress-configs CRUD", () => {
  it("creates, lists, updates and deletes a stress config", async () => {
    const created = await request(app)
      .post("/api/projects/demo/stress-configs")
      .send({
        requestId,
        name: "Load test",
        pattern: { type: "constant", concurrency: 5, durationSec: 30 }
      });
    expect(created.status).toBe(201);
    const id = created.body.id;

    const listed = await request(app).get("/api/projects/demo/stress-configs");
    expect(listed.body).toHaveLength(1);

    const filtered = await request(app).get(`/api/projects/demo/stress-configs?requestId=${requestId}`);
    expect(filtered.body).toHaveLength(1);

    const updated = await request(app)
      .patch(`/api/projects/demo/stress-configs/${id}`)
      .send({ pattern: { type: "spike", baseConcurrency: 1, spikeConcurrency: 20, spikeAtSec: 5, spikeDurationSec: 5, totalDurationSec: 20 } });
    expect(updated.status).toBe(200);
    expect(updated.body.pattern.type).toBe("spike");

    expect((await request(app).delete(`/api/projects/demo/stress-configs/${id}`)).status).toBe(204);
    expect((await request(app).get("/api/projects/demo/stress-configs")).body).toEqual([]);
  });

  it("rejects a requestId that does not exist with 400", async () => {
    const response = await request(app)
      .post("/api/projects/demo/stress-configs")
      .send({ requestId: "00000000-0000-4000-8000-000000000000", name: "x", pattern: { type: "constant", concurrency: 1, durationSec: 1 } });
    expect(response.status).toBe(400);
  });

  it("rejects an unknown pattern type with 400", async () => {
    const response = await request(app)
      .post("/api/projects/demo/stress-configs")
      .send({ requestId, name: "x", pattern: { type: "not_a_real_pattern" } });
    expect(response.status).toBe(400);
  });
});
