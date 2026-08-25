import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { createApp } from "../src/main/app.js";
import { makeTempProjectsDir, removeTempDir } from "./helpers/tempDir.js";
import { SelfSignedTestServer } from "./helpers/selfSignedServer.js";

let app: Express;
let projectsDir: string;
let server: SelfSignedTestServer;

beforeEach(async () => {
  projectsDir = await makeTempProjectsDir();
  app = createApp({ projectsDir });
  await request(app).post("/api/projects").send({ name: "Demo" });
  server = await SelfSignedTestServer.start((req, res) => {
    res.writeHead(200);
    res.end("ok");
  });
});

afterEach(async () => {
  await removeTempDir(projectsDir);
  await server.close();
});

describe("TLS verification precedence (Phase 12): request > environment > project", () => {
  it("rejects a self-signed cert by default (project.settings.verifyTls defaults to true)", async () => {
    const response = await request(app)
      .post("/api/projects/demo/execute")
      .send({ method: "GET", baseUrl: server.url, route: "/" });

    expect(response.body.ok).toBe(false);
    expect(response.body.error.type).toBe("tls");
  });

  it("a project-level override to allow self-signed certs is honored", async () => {
    await request(app).patch("/api/projects/demo").send({ settings: { verifyTls: false } });

    const response = await request(app)
      .post("/api/projects/demo/execute")
      .send({ method: "GET", baseUrl: server.url, route: "/" });

    expect(response.body.ok).toBe(true);
    expect(response.body.response.statusCode).toBe(200);
  });

  it("an active environment's override beats the project setting", async () => {
    // Project stays strict (verify); the active environment allows self-signed.
    const envResponse = await request(app).post("/api/projects/demo/environments").send({ name: "Dev" });
    const environmentId = envResponse.body.id as string;
    await request(app).patch(`/api/projects/demo/environments/${environmentId}`).send({ verifyTls: false });
    await request(app).patch("/api/projects/demo").send({ activeEnvironmentId: environmentId });

    const response = await request(app)
      .post("/api/projects/demo/execute")
      .send({ method: "GET", baseUrl: server.url, route: "/" });

    expect(response.body.ok).toBe(true);
  });

  it("a request-level override beats an environment override that disagrees", async () => {
    // Environment allows self-signed; the request itself insists on verification.
    const envResponse = await request(app).post("/api/projects/demo/environments").send({ name: "Dev" });
    const environmentId = envResponse.body.id as string;
    await request(app).patch(`/api/projects/demo/environments/${environmentId}`).send({ verifyTls: false });
    await request(app).patch("/api/projects/demo").send({ activeEnvironmentId: environmentId });

    const response = await request(app)
      .post("/api/projects/demo/execute")
      .send({ method: "GET", baseUrl: server.url, route: "/", verifyTls: true });

    expect(response.body.ok).toBe(false);
    expect(response.body.error.type).toBe("tls");
  });

  it("an explicit request-level null means 'inherit', falling through to the environment", async () => {
    const envResponse = await request(app).post("/api/projects/demo/environments").send({ name: "Dev" });
    const environmentId = envResponse.body.id as string;
    await request(app).patch(`/api/projects/demo/environments/${environmentId}`).send({ verifyTls: false });
    await request(app).patch("/api/projects/demo").send({ activeEnvironmentId: environmentId });

    const response = await request(app)
      .post("/api/projects/demo/execute")
      .send({ method: "GET", baseUrl: server.url, route: "/", verifyTls: null });

    expect(response.body.ok).toBe(true);
  });
});
