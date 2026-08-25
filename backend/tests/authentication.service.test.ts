import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ProjectRepository } from "../src/repositories/project.repository.js";
import { ProjectService } from "../src/services/project.service.js";
import { RequestService } from "../src/services/request.service.js";
import { VariableService } from "../src/services/variable.service.js";
import { HttpExecutorService } from "../src/services/httpExecutor.service.js";
import { CookieService } from "../src/cookies/cookie.service.js";
import { AuthenticationService } from "../src/authentication/authentication.service.js";
import { ValidationError } from "../src/utils/errors.js";
import { makeTempProjectsDir, removeTempDir } from "./helpers/tempDir.js";
import { TestServer } from "./helpers/testServer.js";
import type { CreateRequestInput } from "../src/models/request.model.js";

let projectsDir: string;
let repository: ProjectRepository;
let projectService: ProjectService;
let requestService: RequestService;
let variableService: VariableService;
let cookieService: CookieService;
let authService: AuthenticationService;

beforeEach(async () => {
  projectsDir = await makeTempProjectsDir();
  repository = new ProjectRepository(projectsDir);
  projectService = new ProjectService(repository);
  requestService = new RequestService(repository);
  variableService = new VariableService(repository);
  cookieService = new CookieService(repository);
  authService = new AuthenticationService(repository, new HttpExecutorService(), variableService, cookieService);
  await projectService.create({ name: "Demo" });
});

afterEach(async () => {
  await removeTempDir(projectsDir);
});

function loginRequestFor(baseUrl: string, route: string, tokenVariableName = "ACCESS_TOKEN"): CreateRequestInput {
  return {
    name: "Login",
    method: "POST",
    baseUrl,
    route,
    extractionRules: [{ id: "r1", variableName: tokenVariableName, jsonPath: "$.access_token" }]
  } as CreateRequestInput;
}

describe("AuthenticationService config CRUD", () => {
  it("returns null when no config has been set", async () => {
    expect(await authService.getConfig("demo")).toBeNull();
  });

  it("stores and returns a config referencing an existing request", async () => {
    const login = await requestService.create("demo", loginRequestFor("http://x", "/login"));

    const config = await authService.setConfig("demo", {
      enabled: true,
      loginRequestId: login.id,
      refreshRequestId: null,
      fallbackLoginRequestId: null,
      tokenVariableName: "ACCESS_TOKEN",
      injectionLocation: "header",
      injectionName: "Authorization",
      injectionValueTemplate: "Bearer $ACCESS_TOKEN$",
      refreshOn401: true,
      reauthTriggerKeyword: "Expired"
    });

    expect(config.loginRequestId).toBe(login.id);
    expect(await authService.getConfig("demo")).toEqual(config);
  });

  it("rejects a config referencing a request id that does not exist", async () => {
    await expect(
      authService.setConfig("demo", {
        enabled: true,
        loginRequestId: "00000000-0000-4000-8000-000000000000",
        refreshRequestId: null,
        fallbackLoginRequestId: null,
        tokenVariableName: "ACCESS_TOKEN",
        injectionLocation: "header",
        injectionName: "Authorization",
        injectionValueTemplate: "Bearer $ACCESS_TOKEN$",
        refreshOn401: true,
        reauthTriggerKeyword: "Expired"
      })
    ).rejects.toThrow(ValidationError);
  });

  it("clears the config back to null", async () => {
    const login = await requestService.create("demo", loginRequestFor("http://x", "/login"));
    await authService.setConfig("demo", {
      enabled: true,
      loginRequestId: login.id,
      refreshRequestId: null,
      fallbackLoginRequestId: null,
      tokenVariableName: "ACCESS_TOKEN",
      injectionLocation: "header",
      injectionName: "Authorization",
      injectionValueTemplate: "Bearer $ACCESS_TOKEN$",
      refreshOn401: true,
      reauthTriggerKeyword: "Expired"
    });

    await authService.clearConfig("demo");
    expect(await authService.getConfig("demo")).toBeNull();
  });
});

describe("AuthenticationService.reauthenticate", () => {
  it("reports failure when no config exists", async () => {
    expect(await authService.reauthenticate("demo")).toEqual({ succeeded: false });
  });

  it("succeeds via the login strategy when only login is configured", async () => {
    const target = await TestServer.start((_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ access_token: "logged-in-token" }));
    });
    const login = await requestService.create("demo", loginRequestFor(target.url, "/login"));
    await authService.setConfig("demo", {
      enabled: true,
      loginRequestId: login.id,
      refreshRequestId: null,
      fallbackLoginRequestId: null,
      tokenVariableName: "ACCESS_TOKEN",
      injectionLocation: "header",
      injectionName: "Authorization",
      injectionValueTemplate: "Bearer $ACCESS_TOKEN$",
      refreshOn401: true,
      reauthTriggerKeyword: "Expired"
    });

    const outcome = await authService.reauthenticate("demo");

    expect(outcome).toEqual({ succeeded: true, strategy: "login" });
    const token = (await variableService.list("demo")).find((v) => v.name === "ACCESS_TOKEN");
    expect(token?.source).toEqual({ type: "list", values: ["logged-in-token"] });
    await target.close();
  });

  it("tries refresh first and never calls login when refresh succeeds", async () => {
    let loginCalls = 0;
    const target = await TestServer.start((req, res) => {
      if (req.url === "/refresh") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ access_token: "refreshed-token" }));
        return;
      }
      loginCalls += 1;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ access_token: "logged-in-token" }));
    });

    const login = await requestService.create("demo", loginRequestFor(target.url, "/login"));
    const refresh = await requestService.create("demo", loginRequestFor(target.url, "/refresh"));
    await authService.setConfig("demo", {
      enabled: true,
      loginRequestId: login.id,
      refreshRequestId: refresh.id,
      fallbackLoginRequestId: null,
      tokenVariableName: "ACCESS_TOKEN",
      injectionLocation: "header",
      injectionName: "Authorization",
      injectionValueTemplate: "Bearer $ACCESS_TOKEN$",
      refreshOn401: true,
      reauthTriggerKeyword: "Expired"
    });

    const outcome = await authService.reauthenticate("demo");

    expect(outcome).toEqual({ succeeded: true, strategy: "refresh" });
    expect(loginCalls).toBe(0);
    await target.close();
  });

  it("falls back to login when refresh fails", async () => {
    const target = await TestServer.start((req, res) => {
      if (req.url === "/refresh") {
        res.writeHead(401);
        res.end();
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ access_token: "logged-in-token" }));
    });

    const login = await requestService.create("demo", loginRequestFor(target.url, "/login"));
    const refresh = await requestService.create("demo", loginRequestFor(target.url, "/refresh"));
    await authService.setConfig("demo", {
      enabled: true,
      loginRequestId: login.id,
      refreshRequestId: refresh.id,
      fallbackLoginRequestId: null,
      tokenVariableName: "ACCESS_TOKEN",
      injectionLocation: "header",
      injectionName: "Authorization",
      injectionValueTemplate: "Bearer $ACCESS_TOKEN$",
      refreshOn401: true,
      reauthTriggerKeyword: "Expired"
    });

    expect(await authService.reauthenticate("demo")).toEqual({ succeeded: true, strategy: "login" });
    await target.close();
  });

  it("falls back to the fallback login when both refresh and login fail", async () => {
    const target = await TestServer.start((req, res) => {
      if (req.url === "/fallback") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ access_token: "fallback-token" }));
        return;
      }
      res.writeHead(401);
      res.end();
    });

    const login = await requestService.create("demo", loginRequestFor(target.url, "/login"));
    const refresh = await requestService.create("demo", loginRequestFor(target.url, "/refresh"));
    const fallback = await requestService.create("demo", loginRequestFor(target.url, "/fallback"));
    await authService.setConfig("demo", {
      enabled: true,
      loginRequestId: login.id,
      refreshRequestId: refresh.id,
      fallbackLoginRequestId: fallback.id,
      tokenVariableName: "ACCESS_TOKEN",
      injectionLocation: "header",
      injectionName: "Authorization",
      injectionValueTemplate: "Bearer $ACCESS_TOKEN$",
      refreshOn401: true,
      reauthTriggerKeyword: "Expired"
    });

    expect(await authService.reauthenticate("demo")).toEqual({ succeeded: true, strategy: "fallback" });
    await target.close();
  });

  it("reports failure when every configured strategy fails", async () => {
    const target = await TestServer.start((_req, res) => {
      res.writeHead(401);
      res.end();
    });

    const login = await requestService.create("demo", loginRequestFor(target.url, "/login"));
    await authService.setConfig("demo", {
      enabled: true,
      loginRequestId: login.id,
      refreshRequestId: null,
      fallbackLoginRequestId: null,
      tokenVariableName: "ACCESS_TOKEN",
      injectionLocation: "header",
      injectionName: "Authorization",
      injectionValueTemplate: "Bearer $ACCESS_TOKEN$",
      refreshOn401: true,
      reauthTriggerKeyword: "Expired"
    });

    expect(await authService.reauthenticate("demo")).toEqual({ succeeded: false });
    await target.close();
  });

  it("does not count success when extraction captures a different variable than tokenVariableName", async () => {
    const target = await TestServer.start((_req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ access_token: "irrelevant-here" }));
    });

    // Extraction rule captures ACCESS_TOKEN, but config expects SESSION_TOKEN.
    const login = await requestService.create("demo", loginRequestFor(target.url, "/login", "ACCESS_TOKEN"));
    await authService.setConfig("demo", {
      enabled: true,
      loginRequestId: login.id,
      refreshRequestId: null,
      fallbackLoginRequestId: null,
      tokenVariableName: "SESSION_TOKEN",
      injectionLocation: "header",
      injectionName: "Authorization",
      injectionValueTemplate: "Bearer $SESSION_TOKEN$",
      refreshOn401: true,
      reauthTriggerKeyword: "Expired"
    });

    expect(await authService.reauthenticate("demo")).toEqual({ succeeded: false });
    await target.close();
  });
});

describe("AuthenticationService.buildInjection", () => {
  it("returns null when authentication is not enabled", async () => {
    const project = await repository.read("demo");
    expect(authService.buildInjection(project)).toBeNull();
  });

  it("resolves the value template against the project's variables", async () => {
    await variableService.upsertByName("demo", "ACCESS_TOKEN", "resolved-value");
    const login = await requestService.create("demo", loginRequestFor("http://x", "/login"));
    await authService.setConfig("demo", {
      enabled: true,
      loginRequestId: login.id,
      refreshRequestId: null,
      fallbackLoginRequestId: null,
      tokenVariableName: "ACCESS_TOKEN",
      injectionLocation: "header",
      injectionName: "Authorization",
      injectionValueTemplate: "Bearer $ACCESS_TOKEN$",
      refreshOn401: true,
      reauthTriggerKeyword: "Expired"
    });

    const project = await repository.read("demo");
    expect(authService.buildInjection(project)).toEqual({
      location: "header",
      name: "Authorization",
      value: "Bearer resolved-value"
    });
  });
});
