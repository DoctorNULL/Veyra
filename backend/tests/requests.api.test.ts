import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { createApp } from "../src/main/app.js";
import { makeTempProjectsDir, removeTempDir } from "./helpers/tempDir.js";
import { TestServer } from "./helpers/testServer.js";

let app: Express;
let projectsDir: string;

beforeEach(async () => {
  projectsDir = await makeTempProjectsDir();
  app = createApp({ projectsDir });
  await request(app).post("/api/projects").send({ name: "Demo" });
});

afterEach(async () => {
  await removeTempDir(projectsDir);
});

describe("requests CRUD", () => {
  it("creates, lists, updates, duplicates and deletes a request", async () => {
    const created = await request(app)
      .post("/api/projects/demo/requests")
      .send({ name: "Get Users", method: "GET", route: "/users" });
    expect(created.status).toBe(201);
    const id = created.body.id;

    expect((await request(app).get("/api/projects/demo/requests")).body).toHaveLength(1);

    const updated = await request(app)
      .patch(`/api/projects/demo/requests/${id}`)
      .send({ name: "List Users" });
    expect(updated.status).toBe(200);
    expect(updated.body.name).toBe("List Users");

    const duplicated = await request(app).post(`/api/projects/demo/requests/${id}/duplicate`);
    expect(duplicated.status).toBe(201);
    expect(duplicated.body.name).toBe("List Users (copy)");

    expect((await request(app).delete(`/api/projects/demo/requests/${id}`)).status).toBe(204);
    expect((await request(app).get("/api/projects/demo/requests")).body).toHaveLength(1);
  });

  it("accepts non-UUID row ids for headers/query/path params", async () => {
    // The frontend assigns a locally-generated id (e.g. "local-<ts>-<n>") to
    // a header/param row before it has ever been saved — row ids are stable
    // keys, not entity identity, so they must not be required to be UUIDs.
    const created = await request(app)
      .post("/api/projects/demo/requests")
      .send({
        name: "Get User",
        method: "GET",
        route: "/users/{id}",
        pathParams: [{ id: "local-1700000000000-1", name: "id", value: "42" }],
        headers: [{ id: "local-1700000000000-2", name: "X-Trace", value: "abc" }]
      });

    expect(created.status).toBe(201);
    expect(created.body.pathParams[0].id).toBe("local-1700000000000-1");
  });

  it("rejects an unsupported HTTP method", async () => {
    const response = await request(app)
      .post("/api/projects/demo/requests")
      .send({ name: "Bad", method: "TRACE" });
    expect(response.status).toBe(400);
  });

  it("returns 404 for a request in a project that does not exist", async () => {
    expect((await request(app).get("/api/projects/missing/requests")).status).toBe(404);
  });

  it("returns 404 for an unknown request id", async () => {
    expect((await request(app).get("/api/projects/demo/requests/does-not-exist")).status).toBe(404);
  });
});

describe("categories", () => {
  it("creates, renames and deletes a category, un-categorizing its requests", async () => {
    const category = await request(app).post("/api/projects/demo/categories").send({ name: "Users" });
    expect(category.status).toBe(201);

    const req = await request(app)
      .post("/api/projects/demo/requests")
      .send({ name: "Get Users", method: "GET", categoryId: category.body.id });

    const renamed = await request(app)
      .patch(`/api/projects/demo/categories/${category.body.id}`)
      .send({ name: "Accounts" });
    expect(renamed.body.name).toBe("Accounts");

    expect((await request(app).delete(`/api/projects/demo/categories/${category.body.id}`)).status).toBe(204);

    const survivor = await request(app).get(`/api/projects/demo/requests/${req.body.id}`);
    expect(survivor.body.categoryId).toBeNull();
  });
});

describe("POST /api/projects/:slug/execute", () => {
  it("executes a live request end-to-end through the API", async () => {
    const target = await TestServer.start((req, res) => {
      res.writeHead(201, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ received: req.url }));
    });

    const response = await request(app)
      .post("/api/projects/demo/execute")
      .send({ method: "GET", baseUrl: target.url, route: "/ping" });

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(true);
    expect(response.body.response.statusCode).toBe(201);
    expect(JSON.parse(response.body.response.body)).toEqual({ received: "/ping" });

    await target.close();
  });

  it("still returns HTTP 200 from Veyra when the target is unreachable", async () => {
    const response = await request(app)
      .post("/api/projects/demo/execute")
      .send({ method: "GET", baseUrl: "http://127.0.0.1:1", route: "/" });

    expect(response.status).toBe(200);
    expect(response.body.ok).toBe(false);
    expect(response.body.error.type).toBeDefined();

    // The server itself is unharmed.
    expect((await request(app).get("/api/health")).status).toBe(200);
  });

  it("applies the project's default headers and settings", async () => {
    let receivedHeaders: Record<string, string> = {};
    const target = await TestServer.start((req, res) => {
      receivedHeaders = req.headers as Record<string, string>;
      res.writeHead(200);
      res.end();
    });

    await request(app).patch("/api/projects/demo").send({
      settings: {
        defaultHeaders: [{ id: crypto.randomUUID(), name: "X-Project", value: "demo", enabled: true }]
      }
    });

    await request(app)
      .post("/api/projects/demo/execute")
      .send({ method: "GET", baseUrl: target.url, route: "/" });

    expect(receivedHeaders["x-project"]).toBe("demo");
    await target.close();
  });

  it("rejects an execute request missing a method", async () => {
    const response = await request(app)
      .post("/api/projects/demo/execute")
      .send({ baseUrl: "http://example.com" });
    expect(response.status).toBe(400);
  });
});
