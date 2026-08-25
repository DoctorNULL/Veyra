import { beforeEach, describe, expect, it, vi } from "vitest";
import { useVariablesStore } from "./variablesStore";
import { variablesApi } from "../services/variablesApi";
import { environmentsApi } from "../services/environmentsApi";
import { projectsApi } from "../services/projectsApi";
import type { Environment, Variable } from "../models/variable";
import type { Project } from "../models/project";

vi.mock("../services/variablesApi", () => ({
  variablesApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() }
}));
vi.mock("../services/environmentsApi", () => ({
  environmentsApi: { list: vi.fn(), create: vi.fn(), rename: vi.fn(), remove: vi.fn() }
}));
vi.mock("../services/projectsApi", () => ({
  projectsApi: { get: vi.fn(), update: vi.fn() }
}));

const variablesMock = vi.mocked(variablesApi);
const environmentsMock = vi.mocked(environmentsApi);
const projectsMock = vi.mocked(projectsApi);

function variable(overrides: Partial<Variable> = {}): Variable {
  return {
    id: "var-1",
    name: "USERNAME",
    source: { type: "list", values: ["alex"] },
    environmentOverrides: {},
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides
  };
}

function environment(overrides: Partial<Environment> = {}): Environment {
  return { id: "env-1", name: "Staging", verifyTls: null, createdAt: "2026-01-01T00:00:00.000Z", ...overrides };
}

beforeEach(() => {
  vi.clearAllMocks();
  useVariablesStore.setState({
    projectSlug: null,
    variables: [],
    environments: [],
    activeEnvironmentId: null,
    loading: false,
    error: null
  });
  environmentsMock.list.mockResolvedValue([]);
  variablesMock.list.mockResolvedValue([]);
  projectsMock.get.mockResolvedValue({ activeEnvironmentId: null } as Project);
});

describe("load", () => {
  it("loads variables, environments, and the active environment id together", async () => {
    variablesMock.list.mockResolvedValue([variable()]);
    environmentsMock.list.mockResolvedValue([environment()]);
    projectsMock.get.mockResolvedValue({ activeEnvironmentId: "env-1" } as Project);

    await useVariablesStore.getState().load("demo");

    const state = useVariablesStore.getState();
    expect(state.variables).toHaveLength(1);
    expect(state.environments).toHaveLength(1);
    expect(state.activeEnvironmentId).toBe("env-1");
  });

  it("surfaces a load failure without throwing", async () => {
    variablesMock.list.mockRejectedValue(new Error("network down"));

    await useVariablesStore.getState().load("demo");

    expect(useVariablesStore.getState().error).toBe("network down");
  });
});

describe("createVariable / saveVariable / deleteVariable", () => {
  it("creates and appends a variable", async () => {
    useVariablesStore.setState({ projectSlug: "demo" });
    variablesMock.create.mockResolvedValue(variable());

    await useVariablesStore.getState().createVariable({
      name: "USERNAME",
      source: { type: "list", values: [] },
      environmentOverrides: {}
    });

    expect(useVariablesStore.getState().variables).toHaveLength(1);
  });

  it("replaces a variable in place on save", async () => {
    useVariablesStore.setState({ projectSlug: "demo", variables: [variable()] });
    variablesMock.update.mockResolvedValue(variable({ name: "RENAMED" }));

    await useVariablesStore.getState().saveVariable("var-1", { name: "RENAMED" });

    expect(useVariablesStore.getState().variables[0].name).toBe("RENAMED");
  });

  it("removes a variable on delete", async () => {
    useVariablesStore.setState({ projectSlug: "demo", variables: [variable()] });
    variablesMock.remove.mockResolvedValue(undefined);

    await useVariablesStore.getState().deleteVariable("var-1");

    expect(useVariablesStore.getState().variables).toEqual([]);
  });
});

describe("setVariableOverride", () => {
  it("adds an override for the given environment", async () => {
    useVariablesStore.setState({ projectSlug: "demo", variables: [variable()] });
    variablesMock.update.mockResolvedValue(
      variable({ environmentOverrides: { "env-1": ["staging-value"] } })
    );

    await useVariablesStore.getState().setVariableOverride("var-1", "env-1", ["staging-value"]);

    expect(variablesMock.update).toHaveBeenCalledWith("demo", "var-1", {
      environmentOverrides: { "env-1": ["staging-value"] }
    });
  });

  it("removes the override key entirely when cleared to an empty list", async () => {
    useVariablesStore.setState({
      projectSlug: "demo",
      variables: [variable({ environmentOverrides: { "env-1": ["staging-value"] } })]
    });
    variablesMock.update.mockResolvedValue(variable({ environmentOverrides: {} }));

    await useVariablesStore.getState().setVariableOverride("var-1", "env-1", []);

    expect(variablesMock.update).toHaveBeenCalledWith("demo", "var-1", { environmentOverrides: {} });
  });
});

describe("environments", () => {
  it("creates an environment", async () => {
    useVariablesStore.setState({ projectSlug: "demo" });
    environmentsMock.create.mockResolvedValue(environment());

    await useVariablesStore.getState().createEnvironment("Staging");

    expect(useVariablesStore.getState().environments).toHaveLength(1);
  });

  it("clears overrides and active status when an environment is deleted", async () => {
    useVariablesStore.setState({
      projectSlug: "demo",
      environments: [environment()],
      variables: [variable({ environmentOverrides: { "env-1": ["x"] } })],
      activeEnvironmentId: "env-1"
    });
    environmentsMock.remove.mockResolvedValue(undefined);

    await useVariablesStore.getState().deleteEnvironment("env-1");

    const state = useVariablesStore.getState();
    expect(state.environments).toEqual([]);
    expect(state.variables[0].environmentOverrides).toEqual({});
    expect(state.activeEnvironmentId).toBeNull();
  });

  it("switches the active environment and persists it via the project", async () => {
    useVariablesStore.setState({ projectSlug: "demo" });
    projectsMock.update.mockResolvedValue({} as Project);

    await useVariablesStore.getState().setActiveEnvironment("env-1");

    expect(projectsMock.update).toHaveBeenCalledWith("demo", { activeEnvironmentId: "env-1" });
    expect(useVariablesStore.getState().activeEnvironmentId).toBe("env-1");
  });
});
