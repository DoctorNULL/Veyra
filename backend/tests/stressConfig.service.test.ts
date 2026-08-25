import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ProjectRepository } from "../src/repositories/project.repository.js";
import { ProjectService } from "../src/services/project.service.js";
import { RequestService } from "../src/services/request.service.js";
import { StressConfigService } from "../src/services/stressConfig.service.js";
import { NotFoundError, ValidationError } from "../src/utils/errors.js";
import { makeTempProjectsDir, removeTempDir } from "./helpers/tempDir.js";

let projectsDir: string;
let repository: ProjectRepository;
let stressConfigService: StressConfigService;
let requestId: string;

beforeEach(async () => {
  projectsDir = await makeTempProjectsDir();
  repository = new ProjectRepository(projectsDir);
  const projectService = new ProjectService(repository);
  const requestService = new RequestService(repository);
  stressConfigService = new StressConfigService(repository);
  await projectService.create({ name: "Demo" });
  const request = await requestService.create("demo", { name: "Get widget", method: "GET" });
  requestId = request.id;
});

afterEach(async () => {
  await removeTempDir(projectsDir);
});

describe("StressConfigService.create", () => {
  it("creates a constant-pattern config", async () => {
    const config = await stressConfigService.create("demo", {
      requestId,
      name: "Load test",
      pattern: { type: "constant", concurrency: 5, durationSec: 30 }
    });

    expect(config.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(config.pattern).toEqual({ type: "constant", concurrency: 5, durationSec: 30 });
    expect(config.alertRules).toEqual({ maxErrorRatePercent: null, maxP99LatencyMs: null });
  });

  it("rejects a requestId that does not exist", async () => {
    await expect(
      stressConfigService.create("demo", {
        requestId: "00000000-0000-4000-8000-000000000000",
        name: "x",
        pattern: { type: "constant", concurrency: 1, durationSec: 1 }
      })
    ).rejects.toThrow(ValidationError);
  });

  it("persists the config inside the project container", async () => {
    await stressConfigService.create("demo", {
      requestId,
      name: "Load test",
      pattern: { type: "constant", concurrency: 5, durationSec: 30 }
    });
    const project = await repository.read("demo");
    expect(project.stressConfigurations).toHaveLength(1);
  });
});

describe("StressConfigService.list", () => {
  it("filters by requestId when supplied", async () => {
    const requestService = new RequestService(repository);
    const other = await requestService.create("demo", { name: "Other", method: "GET" });
    await stressConfigService.create("demo", {
      requestId,
      name: "A",
      pattern: { type: "constant", concurrency: 1, durationSec: 1 }
    });
    await stressConfigService.create("demo", {
      requestId: other.id,
      name: "B",
      pattern: { type: "constant", concurrency: 1, durationSec: 1 }
    });

    expect(await stressConfigService.list("demo", requestId)).toHaveLength(1);
    expect(await stressConfigService.list("demo")).toHaveLength(2);
  });
});

describe("StressConfigService.update", () => {
  it("merges only the supplied fields", async () => {
    const created = await stressConfigService.create("demo", {
      requestId,
      name: "A",
      pattern: { type: "constant", concurrency: 1, durationSec: 1 }
    });
    const updated = await stressConfigService.update("demo", created.id, {
      pattern: { type: "ramp", startConcurrency: 0, endConcurrency: 10, rampSec: 20, holdSec: 5 }
    });

    expect(updated.name).toBe("A");
    expect(updated.pattern.type).toBe("ramp");
  });

  it("fails for a config that does not exist", async () => {
    await expect(
      stressConfigService.update("demo", "missing-id", { name: "x" })
    ).rejects.toThrow(NotFoundError);
  });
});

describe("StressConfigService.delete", () => {
  it("removes the config", async () => {
    const created = await stressConfigService.create("demo", {
      requestId,
      name: "A",
      pattern: { type: "constant", concurrency: 1, durationSec: 1 }
    });
    await stressConfigService.delete("demo", created.id);
    expect(await stressConfigService.list("demo")).toEqual([]);
  });

  it("fails for a config that does not exist", async () => {
    await expect(stressConfigService.delete("demo", "missing-id")).rejects.toThrow(NotFoundError);
  });
});
