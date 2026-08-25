import { create } from "zustand";
import { stressConfigsApi } from "../services/stressConfigsApi";
import type { StressConfig, StressConfigDraft } from "../models/stressTest";

interface StressConfigsState {
  projectSlug: string | null;
  stressConfigs: StressConfig[];
  loading: boolean;
  error: string | null;

  load: (projectSlug: string) => Promise<void>;
  createConfig: (input: StressConfigDraft) => Promise<StressConfig>;
  saveConfig: (id: string, patch: Partial<StressConfigDraft>) => Promise<void>;
  deleteConfig: (id: string) => Promise<void>;
}

export const useStressConfigsStore = create<StressConfigsState>((set, get) => ({
  projectSlug: null,
  stressConfigs: [],
  loading: false,
  error: null,

  load: async (projectSlug) => {
    set({ loading: true, error: null, projectSlug });
    try {
      const stressConfigs = await stressConfigsApi.list(projectSlug);
      set({ stressConfigs, loading: false });
    } catch (error) {
      set({ loading: false, error: error instanceof Error ? error.message : "Failed to load stress configs" });
    }
  },

  createConfig: async (input) => {
    const { projectSlug, stressConfigs } = get();
    if (!projectSlug) throw new Error("No active project");
    const created = await stressConfigsApi.create(projectSlug, input);
    set({ stressConfigs: [...stressConfigs, created] });
    return created;
  },

  saveConfig: async (id, patch) => {
    const { projectSlug, stressConfigs } = get();
    if (!projectSlug) throw new Error("No active project");
    const updated = await stressConfigsApi.update(projectSlug, id, patch);
    set({ stressConfigs: stressConfigs.map((c) => (c.id === id ? updated : c)) });
  },

  deleteConfig: async (id) => {
    const { projectSlug, stressConfigs } = get();
    if (!projectSlug) throw new Error("No active project");
    await stressConfigsApi.remove(projectSlug, id);
    set({ stressConfigs: stressConfigs.filter((c) => c.id !== id) });
  }
}));
