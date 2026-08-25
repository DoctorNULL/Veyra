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

describe("variables CRUD", () => {
  it("creates, updates and deletes a variable", async () => {
    const created = await request(app)
      .post("/api/projects/demo/variables")
      .send({ name: "USERNAME", source: { type: "list", values: ["alex", "sam"] } });
    expect(created.status).toBe(201);
    const id = created.body.id;

    const updated = await request(app)
      .patch(`/api/projects/demo/variables/${id}`)
      .send({ source: { type: "list", values: ["alex", "sam", "jo"] } });
    expect(updated.status).toBe(200);
    expect(updated.body.source.values).toEqual(["alex", "sam", "jo"]);

    expect((await request(app).delete(`/api/projects/demo/variables/${id}`)).status).toBe(204);
    expect((await request(app).get("/api/projects/demo/variables")).body).toEqual([]);
  });

  it("rejects an invalid variable name with 400", async () => {
    const response = await request(app)
      .post("/api/projects/demo/variables")
      .send({ name: "has a space", source: { type: "list", values: [] } });
    expect(response.status).toBe(400);
  });
});

describe("environments CRUD", () => {
  it("creates, renames and deletes an environment", async () => {
    const created = await request(app).post("/api/projects/demo/environments").send({ name: "Development" });
    expect(created.status).toBe(201);

    const renamed = await request(app)
      .patch(`/api/projects/demo/environments/${created.body.id}`)
      .send({ name: "Dev" });
    expect(renamed.body.name).toBe("Dev");

    expect((await request(app).delete(`/api/projects/demo/environments/${created.body.id}`)).status).toBe(204);
  });

  it("switches the active environment via PATCH /api/projects/:slug", async () => {
    const env = await request(app).post("/api/projects/demo/environments").send({ name: "Staging" });

    const activated = await request(app).patch("/api/projects/demo").send({ activeEnvironmentId: env.body.id });
    expect(activated.body.activeEnvironmentId).toBe(env.body.id);
  });

  it("rejects activating an environment that does not exist", async () => {
    const response = await request(app)
      .patch("/api/projects/demo")
      .send({ activeEnvironmentId: "00000000-0000-4000-8000-000000000000" });
    expect(response.status).toBe(400);
  });
});

describe("execute — variable resolution end-to-end", () => {
  it("resolves a variable's value into the real outgoing request", async () => {
    let receivedUrl = "";
    const target = await TestServer.start((req, res) => {
      receivedUrl = req.url ?? "";
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end("{}");
    });

    await request(app)
      .post("/api/projects/demo/variables")
      .send({ name: "USER_ID", source: { type: "list", values: ["42"] } });

    const response = await request(app)
      .post("/api/projects/demo/execute")
      .send({ method: "GET", baseUrl: target.url, route: "/users/$USER_ID$" });

    expect(response.body.ok).toBe(true);
    expect(receivedUrl).toBe("/users/42");
    await target.close();
  });

  it("uses the active environment's override over the default pool", async () => {
    let receivedUrl = "";
    const target = await TestServer.start((req, res) => {
      receivedUrl = req.url ?? "";
      res.writeHead(200);
      res.end();
    });

    const variable = await request(app)
      .post("/api/projects/demo/variables")
      .send({ name: "ROUTE_SUFFIX", source: { type: "list", values: ["default"] } });
    const env = await request(app).post("/api/projects/demo/environments").send({ name: "Staging" });
    await request(app)
      .patch(`/api/projects/demo/variables/${variable.body.id}`)
      .send({ environmentOverrides: { [env.body.id]: ["staging"] } });
    await request(app).patch("/api/projects/demo").send({ activeEnvironmentId: env.body.id });

    await request(app)
      .post("/api/projects/demo/execute")
      .send({ method: "GET", baseUrl: target.url, route: "/$ROUTE_SUFFIX$" });

    expect(receivedUrl).toBe("/staging");
    await target.close();
  });

  it("resolves a random-generator variable to a real value", async () => {
    let receivedUrl = "";
    const target = await TestServer.start((req, res) => {
      receivedUrl = req.url ?? "";
      res.writeHead(200);
      res.end();
    });

    await request(app)
      .post("/api/projects/demo/variables")
      .send({ name: "REQ_ID", source: { type: "random", generator: "integer", config: { min: 1, max: 5 } } });

    await request(app)
      .post("/api/projects/demo/execute")
      .send({ method: "GET", baseUrl: target.url, route: "/items/$REQ_ID$" });

    expect(receivedUrl).toMatch(/^\/items\/[1-5]$/);
    await target.close();
  });

  it("leaves an unresolved token literal rather than failing the request", async () => {
    let receivedUrl = "";
    const target = await TestServer.start((req, res) => {
      receivedUrl = req.url ?? "";
      res.writeHead(200);
      res.end();
    });

    const response = await request(app)
      .post("/api/projects/demo/execute")
      .send({ method: "GET", baseUrl: target.url, route: "/$NEVER_DEFINED$" });

    expect(response.body.ok).toBe(true);
    expect(receivedUrl).toBe("/$NEVER_DEFINED$");
    await target.close();
  });
});

describe("execute — extraction end-to-end", () => {
  it("extracts a value from the response and stores it as a variable", async () => {
    const target = await TestServer.start((_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ access_token: "abc123", user: { id: 7 } }));
    });

    const response = await request(app)
      .post("/api/projects/demo/execute")
      .send({
        method: "POST",
        baseUrl: target.url,
        route: "/login",
        extractionRules: [
          { id: "r1", variableName: "ACCESS_TOKEN", jsonPath: "$.access_token" },
          { id: "r2", variableName: "USER_ID", jsonPath: "$.user.id" }
        ]
      });

    expect(response.body.extracted).toEqual([
      { variableName: "ACCESS_TOKEN", jsonPath: "$.access_token", value: "abc123" },
      { variableName: "USER_ID", jsonPath: "$.user.id", value: "7" }
    ]);

    const variables = (await request(app).get("/api/projects/demo/variables")).body;
    expect(variables.find((v: { name: string }) => v.name === "ACCESS_TOKEN").source).toEqual({
      type: "list",
      values: ["abc123"]
    });

    await target.close();
  });

  it("makes an extracted variable available to the very next execute call — manual chaining", async () => {
    const target = await TestServer.start((req, res) => {
      if (req.url === "/login") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ access_token: "captured-token" }));
        return;
      }
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ receivedAuth: req.headers.authorization }));
      });
    });

    await request(app)
      .post("/api/projects/demo/execute")
      .send({
        method: "GET",
        baseUrl: target.url,
        route: "/login",
        extractionRules: [{ id: "r1", variableName: "ACCESS_TOKEN", jsonPath: "$.access_token" }]
      });

    const second = await request(app)
      .post("/api/projects/demo/execute")
      .send({
        method: "GET",
        baseUrl: target.url,
        route: "/protected",
        headers: [{ id: "1", name: "Authorization", value: "Bearer $ACCESS_TOKEN$", enabled: true }]
      });

    expect(JSON.parse(second.body.response.body).receivedAuth).toBe("Bearer captured-token");
    await target.close();
  });

  it("reports an extraction error without failing the request", async () => {
    const target = await TestServer.start((_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    });

    const response = await request(app)
      .post("/api/projects/demo/execute")
      .send({
        method: "GET",
        baseUrl: target.url,
        route: "/",
        extractionRules: [{ id: "r1", variableName: "MISSING", jsonPath: "$.does.not.exist" }]
      });

    expect(response.body.ok).toBe(true);
    expect(response.body.extracted[0].error).toBeDefined();
    await target.close();
  });
});
