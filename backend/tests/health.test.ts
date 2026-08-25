import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { createApp } from "../src/main/app.js";
import { makeTempProjectsDir, removeTempDir } from "./helpers/tempDir.js";

let app: Express;
let projectsDir: string;

beforeAll(async () => {
  projectsDir = await makeTempProjectsDir();
  app = createApp({ projectsDir });
});

afterAll(async () => {
  await removeTempDir(projectsDir);
});

describe("GET /api/health", () => {
  it("returns ok status with version and uptime", async () => {
    const response = await request(app).get("/api/health");

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("ok");
    expect(typeof response.body.version).toBe("string");
    expect(typeof response.body.uptimeSeconds).toBe("number");
  });
});

describe("unknown route", () => {
  it("returns 404 without crashing", async () => {
    const response = await request(app).get("/api/does-not-exist");

    expect(response.status).toBe(404);
  });
});
