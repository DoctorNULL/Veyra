import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSettingsStore } from "./settingsStore";
import { projectsApi } from "../services/projectsApi";
import type { Project, ProjectSettings } from "../models/project";

vi.mock("../services/projectsApi", () => ({
  projectsApi: { get: vi.fn(), update: vi.fn() }
}));

const projectsMock = vi.mocked(projectsApi);

function settings(overrides: Partial<ProjectSettings> = {}): ProjectSettings {
  return {
    defaultExpectedResponseTimeMs: 1000,
    requestTimeoutMs: 30_000,
    followRedirects: true,
    verifyTls: true,
    defaultHeaders: [],
    defaultExportFormat: "html",
    ...overrides
  };
}

function project(overrides: Partial<Project> = {}): Project {
  return {
    id: "p1",
    slug: "demo",
    name: "Demo",
    description: "",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    schemaVersion: 1,
    settings: settings(),
    categories: [],
    requests: [],
    variables: [],
    environments: [],
    activeEnvironmentId: null,
    authentication: null,
    cookies: [],
    testCases: [],
    stressConfigurations: [],
    ...overrides
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  useSettingsStore.setState({ projectSlug: null, settings: null, loading: false, error: null });
});

describe("load", () => {
  it("fetches the project and stores its settings", async () => {
    projectsMock.get.mockResolvedValue(project({ settings: settings({ verifyTls: false }) }));

    await useSettingsStore.getState().load("demo");

    const state = useSettingsStore.getState();
    expect(state.settings?.verifyTls).toBe(false);
    expect(state.loading).toBe(false);
  });

  it("surfaces a load failure without throwing", async () => {
    projectsMock.get.mockRejectedValue(new Error("network down"));

    await useSettingsStore.getState().load("demo");

    expect(useSettingsStore.getState().error).toBe("network down");
  });
});

describe("save", () => {
  it("patches settings and stores the server's response", async () => {
    useSettingsStore.setState({ projectSlug: "demo", settings: settings() });
    projectsMock.update.mockResolvedValue(project({ settings: settings({ requestTimeoutMs: 5000 }) }));

    await useSettingsStore.getState().save({ requestTimeoutMs: 5000 });

    expect(projectsMock.update).toHaveBeenCalledWith("demo", { settings: { requestTimeoutMs: 5000 } });
    expect(useSettingsStore.getState().settings?.requestTimeoutMs).toBe(5000);
  });

  it("throws without an active project", async () => {
    useSettingsStore.setState({ projectSlug: null });

    await expect(useSettingsStore.getState().save({ verifyTls: false })).rejects.toThrow("No active project");
  });
});
