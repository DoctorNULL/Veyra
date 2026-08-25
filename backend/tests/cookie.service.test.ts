import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ProjectRepository } from "../src/repositories/project.repository.js";
import { ProjectService } from "../src/services/project.service.js";
import { CookieService } from "../src/cookies/cookie.service.js";
import { NotFoundError, ValidationError } from "../src/utils/errors.js";
import type { ParsedCookie } from "../src/cookies/cookieJar.js";
import { makeTempProjectsDir, removeTempDir } from "./helpers/tempDir.js";

let projectsDir: string;
let repository: ProjectRepository;
let projectService: ProjectService;
let cookieService: CookieService;

function parsed(overrides: Partial<ParsedCookie> = {}): ParsedCookie {
  return {
    name: "session",
    value: "abc",
    domain: "example.com",
    path: "/",
    expiresAt: null,
    secure: false,
    httpOnly: false,
    sameSite: null,
    priority: null,
    hostOnly: false,
    ...overrides
  };
}

beforeEach(async () => {
  projectsDir = await makeTempProjectsDir();
  repository = new ProjectRepository(projectsDir);
  projectService = new ProjectService(repository);
  cookieService = new CookieService(repository);
  await projectService.create({ name: "Demo" });
});

afterEach(async () => {
  await removeTempDir(projectsDir);
});

describe("CookieService.captureFromResponse", () => {
  it("stores a newly captured cookie and reports it as added", async () => {
    const { applied, changes } = await cookieService.captureFromResponse("demo", [parsed()]);

    expect(applied).toHaveLength(1);
    expect(changes).toEqual([{ name: "session", domain: "example.com", action: "added" }]);
    expect(await cookieService.list("demo")).toHaveLength(1);
  });

  it("upserts by (name, domain, path) rather than duplicating, reporting an update", async () => {
    await cookieService.captureFromResponse("demo", [parsed({ value: "abc" })]);
    const { changes } = await cookieService.captureFromResponse("demo", [parsed({ value: "def" })]);

    expect(changes).toEqual([{ name: "session", domain: "example.com", action: "updated" }]);
    const cookies = await cookieService.list("demo");
    expect(cookies).toHaveLength(1);
    expect(cookies[0].value).toBe("def");
  });

  it("treats different paths for the same name/domain as distinct cookies", async () => {
    await cookieService.captureFromResponse("demo", [
      parsed({ value: "a", path: "/" }),
      parsed({ value: "b", path: "/api" })
    ]);

    expect(await cookieService.list("demo")).toHaveLength(2);
  });

  it("does not store an already-expired cookie", async () => {
    const { changes } = await cookieService.captureFromResponse("demo", [
      parsed({ expiresAt: new Date(Date.now() - 1000).toISOString() })
    ]);

    expect(changes).toEqual([{ name: "session", domain: "example.com", action: "expired" }]);
    expect(await cookieService.list("demo")).toEqual([]);
  });

  it("removes an existing cookie when a later capture expires it, reporting a deletion", async () => {
    await cookieService.captureFromResponse("demo", [parsed()]);
    const { changes } = await cookieService.captureFromResponse("demo", [
      parsed({ expiresAt: new Date(Date.now() - 1000).toISOString() })
    ]);

    expect(changes).toEqual([{ name: "session", domain: "example.com", action: "deleted" }]);
    expect(await cookieService.list("demo")).toEqual([]);
  });

  it("persists SameSite, Priority, and hostOnly", async () => {
    const { applied } = await cookieService.captureFromResponse("demo", [
      parsed({ sameSite: "Strict", priority: "High", hostOnly: true })
    ]);

    expect(applied[0]).toMatchObject({ sameSite: "Strict", priority: "High", hostOnly: true });
  });
});

describe("CookieService.create / update", () => {
  it("manually adds a cookie", async () => {
    const cookie = await cookieService.create("demo", { name: "theme", value: "dark", domain: "example.com" });

    expect(cookie.name).toBe("theme");
    expect(cookie.path).toBe("/");
    expect(await cookieService.list("demo")).toHaveLength(1);
  });

  it("edits an existing cookie in place", async () => {
    const cookie = await cookieService.create("demo", { name: "theme", value: "dark", domain: "example.com" });

    const updated = await cookieService.update("demo", cookie.id, { value: "light" });

    expect(updated.value).toBe("light");
    expect(updated.name).toBe("theme");
  });

  it("rejects an update with no fields", async () => {
    const cookie = await cookieService.create("demo", { name: "theme", value: "dark", domain: "example.com" });

    await expect(cookieService.update("demo", cookie.id, {})).rejects.toThrow(ValidationError);
  });

  it("fails to update a cookie that does not exist", async () => {
    await expect(cookieService.update("demo", "missing", { value: "x" })).rejects.toThrow(NotFoundError);
  });
});

describe("CookieService.remove / clear", () => {
  it("removes a single cookie by id", async () => {
    const { applied } = await cookieService.captureFromResponse("demo", [parsed()]);

    await cookieService.remove("demo", applied[0].id);
    expect(await cookieService.list("demo")).toEqual([]);
  });

  it("fails to remove a cookie that does not exist", async () => {
    await expect(cookieService.remove("demo", "missing")).rejects.toThrow(NotFoundError);
  });

  it("clears every cookie", async () => {
    await cookieService.captureFromResponse("demo", [
      parsed({ name: "a", value: "1" }),
      parsed({ name: "b", value: "2" })
    ]);

    await cookieService.clear("demo");
    expect(await cookieService.list("demo")).toEqual([]);
  });

  it("clears only cookies for the given domain", async () => {
    await cookieService.captureFromResponse("demo", [
      parsed({ name: "a", value: "1", domain: "example.com" }),
      parsed({ name: "b", value: "2", domain: "other.com" })
    ]);

    await cookieService.clear("demo", "example.com");

    const remaining = await cookieService.list("demo");
    expect(remaining).toHaveLength(1);
    expect(remaining[0].domain).toBe("other.com");
  });
});
