import { afterEach, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import type { Express } from "express";
import { createApp } from "../src/main/app.js";
import { makeTempProjectsDir, removeTempDir } from "./helpers/tempDir.js";

let app: Express;
let projectsDir: string;

beforeEach(async () => {
  projectsDir = await makeTempProjectsDir();
  app = createApp({ projectsDir });
});

afterEach(async () => {
  await removeTempDir(projectsDir);
});

describe("POST /api/projects", () => {
  it("creates a project and returns 201", async () => {
    const response = await request(app)
      .post("/api/projects")
      .send({ name: "Orders API", description: "Order endpoints" });

    expect(response.status).toBe(201);
    expect(response.body.slug).toBe("orders-api");
    expect(response.body.name).toBe("Orders API");
  });

  it("rejects a missing or blank name with 400", async () => {
    expect((await request(app).post("/api/projects").send({})).status).toBe(400);
    expect((await request(app).post("/api/projects").send({ name: "   " })).status).toBe(400);
  });
});

describe("GET /api/projects", () => {
  it("lists created projects as summaries", async () => {
    await request(app).post("/api/projects").send({ name: "Alpha" });
    await request(app).post("/api/projects").send({ name: "Beta" });

    const response = await request(app).get("/api/projects");

    expect(response.status).toBe(200);
    expect(response.body.projects).toHaveLength(2);
    expect(response.body.failed).toEqual([]);
    expect(response.body.projects[0]).toHaveProperty("counts");
  });

  it("returns an empty list when no projects exist", async () => {
    const response = await request(app).get("/api/projects");

    expect(response.status).toBe(200);
    expect(response.body.projects).toEqual([]);
  });
});

describe("GET /api/projects/:slug", () => {
  it("returns the full project", async () => {
    await request(app).post("/api/projects").send({ name: "Orders API" });

    const response = await request(app).get("/api/projects/orders-api");

    expect(response.status).toBe(200);
    expect(response.body.name).toBe("Orders API");
    expect(response.body.settings).toBeDefined();
  });

  it("returns 404 for an unknown project", async () => {
    expect((await request(app).get("/api/projects/missing")).status).toBe(404);
  });

  it("returns 400 rather than 404 for a traversal attempt", async () => {
    const response = await request(app).get("/api/projects/..%2F..%2Fetc");

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/invalid project identifier/i);
  });
});

describe("PATCH /api/projects/:slug", () => {
  it("renames a project while keeping its slug", async () => {
    await request(app).post("/api/projects").send({ name: "Orders API" });

    const response = await request(app).patch("/api/projects/orders-api").send({ name: "Billing API" });

    expect(response.status).toBe(200);
    expect(response.body.name).toBe("Billing API");
    expect(response.body.slug).toBe("orders-api");
  });

  it("rejects an empty update body with 400", async () => {
    await request(app).post("/api/projects").send({ name: "Orders API" });

    expect((await request(app).patch("/api/projects/orders-api").send({})).status).toBe(400);
  });

  it("returns 404 for an unknown project", async () => {
    expect((await request(app).patch("/api/projects/missing").send({ name: "x" })).status).toBe(404);
  });
});

describe("DELETE /api/projects/:slug", () => {
  it("deletes a project and returns 204", async () => {
    await request(app).post("/api/projects").send({ name: "Orders API" });

    expect((await request(app).delete("/api/projects/orders-api")).status).toBe(204);
    expect((await request(app).get("/api/projects/orders-api")).status).toBe(404);
  });

  it("returns 404 when deleting a project twice", async () => {
    await request(app).post("/api/projects").send({ name: "Orders API" });
    await request(app).delete("/api/projects/orders-api");

    expect((await request(app).delete("/api/projects/orders-api")).status).toBe(404);
  });
});

describe("POST /api/projects/:slug/duplicate", () => {
  it("duplicates a project", async () => {
    await request(app).post("/api/projects").send({ name: "Orders API" });

    const response = await request(app).post("/api/projects/orders-api/duplicate").send({});

    expect(response.status).toBe(201);
    expect(response.body.slug).toBe("orders-api-copy");
    expect((await request(app).get("/api/projects")).body.projects).toHaveLength(2);
  });
});

describe("export and import over HTTP", () => {
  it("exports a downloadable bundle with secrets stripped by default", async () => {
    await request(app).post("/api/projects").send({ name: "Orders API" });

    const response = await request(app).get("/api/projects/orders-api/export");

    expect(response.status).toBe(200);
    expect(response.headers["content-disposition"]).toContain("orders-api.veyra.json");
    expect(response.body.veyraExportVersion).toBe(1);
    expect(response.body.includesSecrets).toBe(false);
  });

  it("marks the bundle when secrets are explicitly included", async () => {
    await request(app).post("/api/projects").send({ name: "Orders API" });

    const response = await request(app).get("/api/projects/orders-api/export?includeSecrets=true");

    expect(response.body.includesSecrets).toBe(true);
  });

  it("imports a previously exported bundle as a new project", async () => {
    await request(app).post("/api/projects").send({ name: "Orders API" });
    const exported = await request(app).get("/api/projects/orders-api/export");

    const response = await request(app).post("/api/projects/import").send({ bundle: exported.body });

    expect(response.status).toBe(201);
    expect(response.body.name).toBe("Orders API");
    expect(response.body.slug).toBe("orders-api-2");
  });

  it("rejects a bundle that is not a Veyra export with 400", async () => {
    const response = await request(app).post("/api/projects/import").send({ bundle: { junk: true } });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/not a valid veyra project export/i);
  });
});

describe("error handling", () => {
  it("returns 400 with a message rather than crashing on malformed JSON", async () => {
    const response = await request(app)
      .post("/api/projects")
      .set("Content-Type", "application/json")
      .send("{ broken json");

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);

    // The server is still healthy afterwards.
    expect((await request(app).get("/api/health")).status).toBe(200);
  });
});
