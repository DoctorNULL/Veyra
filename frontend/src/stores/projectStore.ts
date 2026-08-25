import { create } from "zustand";
import { projectsApi } from "../services/projectsApi";
import type { ProjectListResult, ProjectSummary } from "../models/project";

const ACTIVE_SLUG_KEY = "veyra.activeProjectSlug";

interface ProjectState {
  projects: ProjectSummary[];
  failed: ProjectListResult["failed"];
  loading: boolean;
  error: string | null;
  /** The project every other section of the app works against. */
  activeSlug: string | null;

  refresh: () => Promise<void>;
  setActive: (slug: string | null) => void;
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  failed: [],
  loading: false,
  error: null,
  activeSlug: localStorage.getItem(ACTIVE_SLUG_KEY),

  refresh: async () => {
    set({ loading: true, error: null });
    try {
      const { projects, failed } = await projectsApi.list();

      // Drop a remembered selection whose project no longer exists.
      const activeSlug = get().activeSlug;
      const stillExists = projects.some((project) => project.slug === activeSlug);
      if (activeSlug && !stillExists) {
        localStorage.removeItem(ACTIVE_SLUG_KEY);
      }

      set({
        projects,
        failed,
        loading: false,
        activeSlug: stillExists ? activeSlug : null
      });
    } catch (error) {
      set({
        loading: false,
        error: error instanceof Error ? error.message : "Failed to load projects"
      });
    }
  },

  setActive: (slug) => {
    if (slug) {
      localStorage.setItem(ACTIVE_SLUG_KEY, slug);
    } else {
      localStorage.removeItem(ACTIVE_SLUG_KEY);
    }
    set({ activeSlug: slug });
  }
}));

/** The active project's summary, or null when nothing is selected. */
export function useActiveProject(): ProjectSummary | null {
  return useProjectStore(
    (state) => state.projects.find((project) => project.slug === state.activeSlug) ?? null
  );
}
