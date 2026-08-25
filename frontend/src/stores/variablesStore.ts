import { create } from "zustand";
import { variablesApi } from "../services/variablesApi";
import { environmentsApi } from "../services/environmentsApi";
import { projectsApi } from "../services/projectsApi";
import type { Environment, Variable, VariableDraft } from "../models/variable";

interface VariablesState {
  projectSlug: string | null;
  variables: Variable[];
  environments: Environment[];
  activeEnvironmentId: string | null;
  loading: boolean;
  error: string | null;

  load: (projectSlug: string) => Promise<void>;

  createVariable: (input: VariableDraft) => Promise<Variable>;
  saveVariable: (id: string, patch: Partial<VariableDraft>) => Promise<void>;
  deleteVariable: (id: string) => Promise<void>;

  setVariableOverride: (variableId: string, environmentId: string, values: string[]) => Promise<void>;

  createEnvironment: (name: string) => Promise<Environment>;
  renameEnvironment: (id: string, name: string) => Promise<void>;
  deleteEnvironment: (id: string) => Promise<void>;
  setActiveEnvironment: (id: string | null) => Promise<void>;
  /** Update an environment's TLS override (Phase 12). */
  updateEnvironmentTls: (environmentId: string, verifyTls: boolean | null) => Promise<void>;
}

export const useVariablesStore = create<VariablesState>((set, get) => ({
  projectSlug: null,
  variables: [],
  environments: [],
  activeEnvironmentId: null,
  loading: false,
  error: null,

  load: async (projectSlug) => {
    set({ loading: true, error: null, projectSlug });
    try {
      const [variables, environments, project] = await Promise.all([
        variablesApi.list(projectSlug),
        environmentsApi.list(projectSlug),
        projectsApi.get(projectSlug)
      ]);
      set({ variables, environments, activeEnvironmentId: project.activeEnvironmentId, loading: false });
    } catch (error) {
      set({ loading: false, error: error instanceof Error ? error.message : "Failed to load variables" });
    }
  },

  createVariable: async (input) => {
    const { projectSlug, variables } = get();
    if (!projectSlug) throw new Error("No active project");
    const created = await variablesApi.create(projectSlug, input);
    set({ variables: [...variables, created] });
    return created;
  },

  saveVariable: async (id, patch) => {
    const { projectSlug, variables } = get();
    if (!projectSlug) throw new Error("No active project");
    const updated = await variablesApi.update(projectSlug, id, patch);
    set({ variables: variables.map((v) => (v.id === id ? updated : v)) });
  },

  deleteVariable: async (id) => {
    const { projectSlug, variables } = get();
    if (!projectSlug) throw new Error("No active project");
    await variablesApi.remove(projectSlug, id);
    set({ variables: variables.filter((v) => v.id !== id) });
  },

  setVariableOverride: async (variableId, environmentId, values) => {
    const { projectSlug, variables } = get();
    if (!projectSlug) throw new Error("No active project");
    const variable = variables.find((v) => v.id === variableId);
    if (!variable) throw new Error("Variable not found");

    const environmentOverrides = { ...variable.environmentOverrides };
    if (values.length === 0) {
      delete environmentOverrides[environmentId];
    } else {
      environmentOverrides[environmentId] = values;
    }

    const updated = await variablesApi.update(projectSlug, variableId, { environmentOverrides });
    set({ variables: variables.map((v) => (v.id === variableId ? updated : v)) });
  },

  createEnvironment: async (name) => {
    const { projectSlug, environments } = get();
    if (!projectSlug) throw new Error("No active project");
    const created = await environmentsApi.create(projectSlug, name);
    set({ environments: [...environments, created] });
    return created;
  },

  renameEnvironment: async (id, name) => {
    const { projectSlug, environments } = get();
    if (!projectSlug) throw new Error("No active project");
    const renamed = await environmentsApi.update(projectSlug, id, { name });
    set({ environments: environments.map((e) => (e.id === id ? renamed : e)) });
  },

  deleteEnvironment: async (id) => {
    const { projectSlug, environments, variables, activeEnvironmentId } = get();
    if (!projectSlug) throw new Error("No active project");
    await environmentsApi.remove(projectSlug, id);
    set({
      environments: environments.filter((e) => e.id !== id),
      variables: variables.map((v) => {
        if (!(id in v.environmentOverrides)) return v;
        const { [id]: _removed, ...rest } = v.environmentOverrides;
        return { ...v, environmentOverrides: rest };
      }),
      activeEnvironmentId: activeEnvironmentId === id ? null : activeEnvironmentId
    });
  },

  setActiveEnvironment: async (id) => {
    const { projectSlug } = get();
    if (!projectSlug) throw new Error("No active project");
    await projectsApi.update(projectSlug, { activeEnvironmentId: id });
    set({ activeEnvironmentId: id });
  },

  updateEnvironmentTls: async (environmentId, verifyTls) => {
    const { projectSlug, environments } = get();
    if (!projectSlug) throw new Error("No active project");
    const updated = await environmentsApi.update(projectSlug, environmentId, { verifyTls });
    set({ environments: environments.map((e) => (e.id === environmentId ? updated : e)) });
  }
}));
