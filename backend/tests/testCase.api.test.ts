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

describe("test-cases CRUD", () => {
  it("creates, lists, updates and deletes a manual test case", async () => {
    const created = await request(app)
      .post("/api/projects/demo/test-cases")
      .send({
        requestId,
        name: "Status is 200",
        assertions: [{ id: "a1", type: "status_code_equals", expectedStatusCode: 200 }]
      });
    expect(created.status).toBe(201);
    const id = created.body.id;

    const listed = await request(app).get("/api/projects/demo/test-cases");
    expect(listed.body).toHaveLength(1);

    const filtered = await request(app).get(`/api/projects/demo/test-cases?requestId=${requestId}`);
    expect(filtered.body).toHaveLength(1);

    const updated = await request(app).patch(`/api/projects/demo/test-cases/${id}`).send({ enabled: false });
    expect(updated.status).toBe(200);
    expect(updated.body.enabled).toBe(false);

    expect((await request(app).delete(`/api/projects/demo/test-cases/${id}`)).status).toBe(204);
    expect((await request(app).get("/api/projects/demo/test-cases")).body).toEqual([]);
  });

  it("rejects a requestId that does not exist with 400", async () => {
    const response = await request(app)
      .post("/api/projects/demo/test-cases")
      .send({ requestId: "00000000-0000-4000-8000-000000000000", name: "x" });
    expect(response.status).toBe(400);
  });

  it("rejects an unknown assertion type with 400", async () => {
    const response = await request(app)
      .post("/api/projects/demo/test-cases")
      .send({ requestId, name: "x", assertions: [{ id: "a1", type: "not_a_real_type" }] });
    expect(response.status).toBe(400);
  });
});

describe("POST /test-cases/generate", () => {
  it("generates test cases from the request's valid response example", async () => {
    await request(app)
      .patch(`/api/projects/demo/requests/${requestId}`)
      .send({ validResponseExample: { expectedStatusCode: 200, expectedContentType: "application/json", body: "{}" } });

    const response = await request(app).post("/api/projects/demo/test-cases/generate").send({ requestId });
    expect(response.status).toBe(201);
    expect(response.body).toHaveLength(1);
    expect(response.body[0].source).toBe("generated");
  });

  it("generates nothing when the request has no valid response example", async () => {
    const response = await request(app).post("/api/projects/demo/test-cases/generate").send({ requestId });
    expect(response.status).toBe(201);
    expect(response.body).toEqual([]);
  });
});

describe("DELETE /test-cases (clear)", () => {
  it("clears all test cases when no filter is provided", async () => {
    await request(app)
      .post("/api/projects/demo/test-cases")
      .send({ requestId, name: "TC 1" });
    await request(app)
      .post("/api/projects/demo/test-cases")
      .send({ requestId, name: "TC 2" });

    const clearRes = await request(app).delete("/api/projects/demo/test-cases");
    expect(clearRes.status).toBe(200);
    expect(clearRes.body).toEqual({ deletedCount: 2 });

    const listed = await request(app).get("/api/projects/demo/test-cases");
    expect(listed.body).toHaveLength(0);
  });

  it("clears test cases by requestId", async () => {
    const createdReq2 = await request(app)
      .post("/api/projects/demo/requests")
      .send({ name: "Post widget", method: "POST", baseUrl: "http://example.test", route: "/widget" });
    const req2Id = createdReq2.body.id;

    await request(app)
      .post("/api/projects/demo/test-cases")
      .send({ requestId, name: "TC Req 1" });
    await request(app)
      .post("/api/projects/demo/test-cases")
      .send({ requestId: req2Id, name: "TC Req 2" });

    const clearRes = await request(app).delete(`/api/projects/demo/test-cases?requestId=${requestId}`);
    expect(clearRes.status).toBe(200);
    expect(clearRes.body).toEqual({ deletedCount: 1 });

    const listed = await request(app).get("/api/projects/demo/test-cases");
    expect(listed.body).toHaveLength(1);
    expect(listed.body[0].name).toBe("TC Req 2");
  });

  it("clears test cases by categoryId and uncategorized", async () => {
    const cat = await request(app).post("/api/projects/demo/categories").send({ name: "Widgets" });
    const catId = cat.body.id;

    const createdReq2 = await request(app)
      .post("/api/projects/demo/requests")
      .send({ name: "Categorized widget", method: "GET", baseUrl: "http://example.test", route: "/widget2", categoryId: catId });
    const req2Id = createdReq2.body.id;

    await request(app)
      .post("/api/projects/demo/test-cases")
      .send({ requestId, name: "TC Uncategorized" });
    await request(app)
      .post("/api/projects/demo/test-cases")
      .send({ requestId: req2Id, name: "TC In Category" });

    // Clear by categoryId
    const clearCatRes = await request(app).delete(`/api/projects/demo/test-cases?categoryId=${catId}`);
    expect(clearCatRes.status).toBe(200);
    expect(clearCatRes.body).toEqual({ deletedCount: 1 });

    let listed = await request(app).get("/api/projects/demo/test-cases");
    expect(listed.body).toHaveLength(1);
    expect(listed.body[0].name).toBe("TC Uncategorized");

    // Clear uncategorized
    const clearUncatRes = await request(app).delete("/api/projects/demo/test-cases?categoryId=uncategorized");
    expect(clearUncatRes.status).toBe(200);
    expect(clearUncatRes.body).toEqual({ deletedCount: 1 });

    listed = await request(app).get("/api/projects/demo/test-cases");
    expect(listed.body).toHaveLength(0);
  });
});

