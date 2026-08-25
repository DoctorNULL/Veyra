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

async function createRequest(baseUrl: string, route: string, extractionRules: unknown[] = []) {
  const response = await request(app)
    .post("/api/projects/demo/requests")
    .send({ name: route, method: "POST", baseUrl, route, extractionRules });
  return response.body.id as string;
}

async function enableAuth(overrides: Record<string, unknown>) {
  return request(app)
    .put("/api/projects/demo/authentication")
    .send({
      enabled: true,
      loginRequestId: null,
      refreshRequestId: null,
      fallbackLoginRequestId: null,
      tokenVariableName: "ACCESS_TOKEN",
      injectionLocation: "header",
      injectionName: "Authorization",
      injectionValueTemplate: "Bearer $ACCESS_TOKEN$",
      refreshOn401: true,
      ...overrides
    });
}

describe("authentication config CRUD via HTTP", () => {
  it("round-trips a config through GET/PUT/DELETE", async () => {
    expect((await request(app).get("/api/projects/demo/authentication")).body).toBeNull();

    const loginId = await createRequest("http://x", "/login");
    const put = await enableAuth({ loginRequestId: loginId });
    expect(put.status).toBe(200);
    expect(put.body.loginRequestId).toBe(loginId);

    expect((await request(app).get("/api/projects/demo/authentication")).body.loginRequestId).toBe(loginId);

    expect((await request(app).delete("/api/projects/demo/authentication")).status).toBe(204);
    expect((await request(app).get("/api/projects/demo/authentication")).body).toBeNull();
  });

  it("rejects a config referencing a non-existent request with 400", async () => {
    const response = await enableAuth({ loginRequestId: "00000000-0000-4000-8000-000000000000" });
    expect(response.status).toBe(400);
  });
});

describe("execute — 401 refresh and retry", () => {
  it("refreshes once on a 401 and retries the original request, which then succeeds", async () => {
    let protectedCalls = 0;
    let lastAuthHeader: string | undefined;

    const target = await TestServer.start((req, res) => {
      if (req.url === "/refresh") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ access_token: "fresh-token" }));
        return;
      }
      protectedCalls += 1;
      lastAuthHeader = req.headers.authorization;
      if (protectedCalls === 1) {
        res.writeHead(401);
        res.end();
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    });

    const refreshId = await createRequest(target.url, "/refresh", [
      { id: "r1", variableName: "ACCESS_TOKEN", jsonPath: "$.access_token" }
    ]);
    await enableAuth({ refreshRequestId: refreshId });

    const response = await request(app)
      .post("/api/projects/demo/execute")
      .send({ method: "GET", baseUrl: target.url, route: "/protected" });

    expect(response.body.ok).toBe(true);
    expect(response.body.response.statusCode).toBe(200);
    expect(response.body.authRetry).toEqual({ attempted: true, succeeded: true, strategy: "refresh" });
    expect(protectedCalls).toBe(2);
    expect(lastAuthHeader).toBe("Bearer fresh-token");

    await target.close();
  });

  it("retries exactly once and gives up when refresh cannot obtain a token", async () => {
    let protectedCalls = 0;
    const target = await TestServer.start((req, res) => {
      if (req.url === "/refresh") {
        res.writeHead(401);
        res.end();
        return;
      }
      protectedCalls += 1;
      res.writeHead(401);
      res.end();
    });

    const refreshId = await createRequest(target.url, "/refresh", [
      { id: "r1", variableName: "ACCESS_TOKEN", jsonPath: "$.access_token" }
    ]);
    await enableAuth({ refreshRequestId: refreshId });

    const response = await request(app)
      .post("/api/projects/demo/execute")
      .send({ method: "GET", baseUrl: target.url, route: "/protected" });

    expect(response.body.response.statusCode).toBe(401);
    expect(response.body.authRetry).toEqual({ attempted: true, succeeded: false });
    // Exactly one attempt — no retry loop when reauthentication fails.
    expect(protectedCalls).toBe(1);

    await target.close();
  });

  it("does not retry when refreshOn401 is disabled", async () => {
    let protectedCalls = 0;
    const target = await TestServer.start((req, res) => {
      if (req.url === "/refresh") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ access_token: "fresh-token" }));
        return;
      }
      protectedCalls += 1;
      res.writeHead(401);
      res.end();
    });

    const refreshId = await createRequest(target.url, "/refresh", [
      { id: "r1", variableName: "ACCESS_TOKEN", jsonPath: "$.access_token" }
    ]);
    await enableAuth({ refreshRequestId: refreshId, refreshOn401: false });

    const response = await request(app)
      .post("/api/projects/demo/execute")
      .send({ method: "GET", baseUrl: target.url, route: "/protected" });

    expect(response.body.response.statusCode).toBe(401);
    expect(response.body.authRetry).toBeUndefined();
    expect(protectedCalls).toBe(1);

    await target.close();
  });
});

describe("execute — automatic token injection", () => {
  it("injects the configured header once a token variable exists, without needing a 401", async () => {
    let receivedAuth: string | undefined;
    const target = await TestServer.start((req, res) => {
      receivedAuth = req.headers.authorization;
      res.writeHead(200);
      res.end();
    });

    const loginId = await createRequest(target.url, "/login");
    await enableAuth({ loginRequestId: loginId, refreshOn401: false });
    await request(app)
      .post("/api/projects/demo/variables")
      .send({ name: "ACCESS_TOKEN", source: { type: "list", values: ["already-have-one"] } });

    await request(app).post("/api/projects/demo/execute").send({ method: "GET", baseUrl: target.url, route: "/data" });

    expect(receivedAuth).toBe("Bearer already-have-one");
    await target.close();
  });

  it("lets an explicit request-level header override the injected one", async () => {
    let receivedAuth: string | undefined;
    const target = await TestServer.start((req, res) => {
      receivedAuth = req.headers.authorization;
      res.writeHead(200);
      res.end();
    });

    const loginId = await createRequest(target.url, "/login");
    await enableAuth({ loginRequestId: loginId, refreshOn401: false });
    await request(app)
      .post("/api/projects/demo/variables")
      .send({ name: "ACCESS_TOKEN", source: { type: "list", values: ["injected-token"] } });

    await request(app)
      .post("/api/projects/demo/execute")
      .send({
        method: "GET",
        baseUrl: target.url,
        route: "/data",
        headers: [{ id: "1", name: "Authorization", value: "Bearer explicit-token", enabled: true }]
      });

    expect(receivedAuth).toBe("Bearer explicit-token");
    await target.close();
  });

  it("injects into a query parameter when injectionLocation is queryParam", async () => {
    let receivedUrl: string | undefined;
    const target = await TestServer.start((req, res) => {
      receivedUrl = req.url;
      res.writeHead(200);
      res.end();
    });

    const loginId = await createRequest(target.url, "/login");
    await enableAuth({
      loginRequestId: loginId,
      refreshOn401: false,
      injectionLocation: "queryParam",
      injectionName: "access_token",
      injectionValueTemplate: "$ACCESS_TOKEN$"
    });
    await request(app)
      .post("/api/projects/demo/variables")
      .send({ name: "ACCESS_TOKEN", source: { type: "list", values: ["qp-token"] } });

    await request(app).post("/api/projects/demo/execute").send({ method: "GET", baseUrl: target.url, route: "/data" });

    expect(receivedUrl).toBe("/data?access_token=qp-token");
    await target.close();
  });

  it("injects into a JSON body field when injectionLocation is body", async () => {
    let receivedBody = "";
    const target = await TestServer.start((req, res) => {
      let body = "";
      req.on("data", (chunk) => (body += chunk));
      req.on("end", () => {
        receivedBody = body;
        res.writeHead(200);
        res.end();
      });
    });

    const loginId = await createRequest(target.url, "/login");
    await enableAuth({
      loginRequestId: loginId,
      refreshOn401: false,
      injectionLocation: "body",
      injectionName: "token",
      injectionValueTemplate: "$ACCESS_TOKEN$"
    });
    await request(app)
      .post("/api/projects/demo/variables")
      .send({ name: "ACCESS_TOKEN", source: { type: "list", values: ["body-token"] } });

    await request(app)
      .post("/api/projects/demo/execute")
      .send({
        method: "POST",
        baseUrl: target.url,
        route: "/data",
        body: { mode: "json", content: JSON.stringify({ existing: "field" }) }
      });

    expect(JSON.parse(receivedBody)).toEqual({ existing: "field", token: "body-token" });
    await target.close();
  });
});

describe("execute — keyword-based reauth trigger", () => {
  it("triggers reauth on a 200 response whose body contains the configured keyword", async () => {
    let protectedCalls = 0;
    const target = await TestServer.start((req, res) => {
      if (req.url === "/refresh") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ access_token: "fresh-token" }));
        return;
      }
      protectedCalls += 1;
      res.writeHead(200, { "Content-Type": "application/json" });
      if (protectedCalls === 1) {
        res.end(JSON.stringify({ error: "Token Expired" }));
        return;
      }
      res.end(JSON.stringify({ ok: true }));
    });

    const refreshId = await createRequest(target.url, "/refresh", [
      { id: "r1", variableName: "ACCESS_TOKEN", jsonPath: "$.access_token" }
    ]);
    await enableAuth({ refreshRequestId: refreshId, refreshOn401: false, reauthTriggerKeyword: "Expired" });

    const response = await request(app)
      .post("/api/projects/demo/execute")
      .send({ method: "GET", baseUrl: target.url, route: "/protected" });

    expect(response.body.authRetry).toEqual({ attempted: true, succeeded: true, strategy: "refresh" });
    expect(protectedCalls).toBe(2);
    await target.close();
  });

  it("does not trigger reauth when no keyword is configured and status is 200", async () => {
    const target = await TestServer.start((_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Token Expired" }));
    });

    const loginId = await createRequest(target.url, "/login");
    await enableAuth({ loginRequestId: loginId, refreshOn401: false, reauthTriggerKeyword: null });

    const response = await request(app)
      .post("/api/projects/demo/execute")
      .send({ method: "GET", baseUrl: target.url, route: "/protected" });

    expect(response.body.authRetry).toBeUndefined();
    await target.close();
  });
});

describe("execute — cookie jar merges with an explicit Cookie header", () => {
  it("keeps jar cookies alongside an explicit Cookie header, with the explicit value winning per-name", async () => {
    let receivedCookie: string | undefined;
    const target = await TestServer.start((req, res) => {
      if (req.url === "/set") {
        res.writeHead(200, { "Set-Cookie": ["session=jar-value; Path=/", "other=jar-only; Path=/"] });
        res.end();
        return;
      }
      receivedCookie = req.headers.cookie;
      res.writeHead(200);
      res.end();
    });

    await request(app).post("/api/projects/demo/execute").send({ method: "GET", baseUrl: target.url, route: "/set" });

    await request(app)
      .post("/api/projects/demo/execute")
      .send({
        method: "GET",
        baseUrl: target.url,
        route: "/data",
        headers: [{ id: "1", name: "Cookie", value: "session=explicit-value", enabled: true }]
      });

    const cookieMap = Object.fromEntries((receivedCookie ?? "").split("; ").map((p) => p.split("=")));
    expect(cookieMap.session).toBe("explicit-value");
    expect(cookieMap.other).toBe("jar-only");

    await target.close();
  });
});

describe("execute — cookie jar", () => {
  it("captures a Set-Cookie response header and replays it on the next request to the same host", async () => {
    let secondRequestCookie: string | undefined;
    const target = await TestServer.start((req, res) => {
      if (req.url === "/set") {
        res.writeHead(200, { "Set-Cookie": "session=abc123; Path=/" });
        res.end();
        return;
      }
      secondRequestCookie = req.headers.cookie;
      res.writeHead(200);
      res.end();
    });

    const first = await request(app)
      .post("/api/projects/demo/execute")
      .send({ method: "GET", baseUrl: target.url, route: "/set" });
    expect(first.body.cookiesCaptured).toEqual([{ name: "session", domain: expect.any(String) }]);

    await request(app).post("/api/projects/demo/execute").send({ method: "GET", baseUrl: target.url, route: "/other" });

    expect(secondRequestCookie).toBe("session=abc123");

    const stored = await request(app).get("/api/projects/demo/cookies");
    expect(stored.body).toHaveLength(1);
    expect(stored.body[0].name).toBe("session");

    await target.close();
  });

  it("removes a cookie via DELETE and clears the whole jar via DELETE without an id", async () => {
    const target = await TestServer.start((_req, res) => {
      res.writeHead(200, { "Set-Cookie": ["a=1; Path=/", "b=2; Path=/"] });
      res.end();
    });

    await request(app).post("/api/projects/demo/execute").send({ method: "GET", baseUrl: target.url, route: "/" });
    const cookies = (await request(app).get("/api/projects/demo/cookies")).body;
    expect(cookies).toHaveLength(2);

    expect((await request(app).delete(`/api/projects/demo/cookies/${cookies[0].id}`)).status).toBe(204);
    expect((await request(app).get("/api/projects/demo/cookies")).body).toHaveLength(1);

    expect((await request(app).delete("/api/projects/demo/cookies")).status).toBe(204);
    expect((await request(app).get("/api/projects/demo/cookies")).body).toEqual([]);

    await target.close();
  });
});
