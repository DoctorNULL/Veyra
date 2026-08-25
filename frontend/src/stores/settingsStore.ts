import { create } from "zustand";
import { projectsApi } from "../services/projectsApi";
import type { ProjectSettings } from "../models/project";

interface SettingsState {
  projectSlug: string | null;
  settings: ProjectSettings | null;
  loading: boolean;
  error: string | null;

  load: (projectSlug: string) => Promise<void>;
  save: (patch: Partial<ProjectSettings>) => Promise<void>;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  projectSlug: null,
  settings: null,
  loading: false,
  error: null,

  load: async (projectSlug) => {
    set({ loading: true, error: null, projectSlug });
    try {
      const project = await projectsApi.get(projectSlug);
      set({ settings: project.settings, loading: false });
    } catch (error) {
      set({
        loading: false,
        error: error instanceof Error ? error.message : "Failed to load settings"
      });
    }
  },

  save: async (patch) => {
    const { projectSlug } = get();
    if (!projectSlug) throw new Error("No active project");
    const project = await projectsApi.update(projectSlug, { settings: patch });
    set({ settings: project.settings });
  }
}));
