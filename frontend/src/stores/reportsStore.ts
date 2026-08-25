import { create } from "zustand";
import { reportsApi } from "../services/reportsApi";
import type { ArchivedReportMeta, ReportFormat, ReportRunType } from "../models/report";

interface ReportsState {
  archived: ArchivedReportMeta[];
  loading: boolean;
  archiving: boolean;
  error: string | null;

  loadArchived: (projectSlug: string) => Promise<void>;
  archive: (projectSlug: string, runType: ReportRunType, runId: string, format: ReportFormat) => Promise<void>;
}

export const useReportsStore = create<ReportsState>((set, get) => ({
  archived: [],
  loading: false,
  archiving: false,
  error: null,

  loadArchived: async (projectSlug) => {
    set({ loading: true, error: null });
    try {
      const archived = await reportsApi.listArchived(projectSlug);
      set({ archived, loading: false });
    } catch (error) {
      set({ loading: false, error: error instanceof Error ? error.message : "Failed to load archived reports" });
    }
  },

  archive: async (projectSlug, runType, runId, format) => {
    set({ archiving: true, error: null });
    try {
      await reportsApi.archive(projectSlug, runType, runId, format);
      set({ archiving: false });
      await get().loadArchived(projectSlug);
    } catch (error) {
      set({ archiving: false, error: error instanceof Error ? error.message : "Failed to archive report" });
      throw error;
    }
  }
}));
