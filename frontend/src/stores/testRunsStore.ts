import { create } from "zustand";
import { testRunsApi } from "../services/testRunsApi";
import type { TestRunDetail, TestRunSummary } from "../models/testRun";

interface TestRunsState {
  history: TestRunSummary[];
  lastRun: TestRunDetail | null;
  selectedRun: TestRunDetail | null;
  running: boolean;
  loading: boolean;
  error: string | null;

  loadHistory: (projectSlug: string) => Promise<void>;
  runBatch: (projectSlug: string, testCaseIds: string[]) => Promise<TestRunDetail>;
  loadRun: (projectSlug: string, runId: string) => Promise<void>;
}

export const useTestRunsStore = create<TestRunsState>((set, get) => ({
  history: [],
  lastRun: null,
  selectedRun: null,
  running: false,
  loading: false,
  error: null,

  loadHistory: async (projectSlug) => {
    set({ loading: true, error: null });
    try {
      const history = await testRunsApi.listHistory(projectSlug);
      set({ history, loading: false });
    } catch (error) {
      set({ loading: false, error: error instanceof Error ? error.message : "Failed to load run history" });
    }
  },

  runBatch: async (projectSlug, testCaseIds) => {
    set({ running: true, error: null });
    try {
      const run = await testRunsApi.run(projectSlug, testCaseIds);
      const summary: TestRunSummary = {
        id: run.id,
        projectSlug: run.projectSlug,
        startedAt: run.startedAt,
        finishedAt: run.finishedAt,
        totalCount: run.totalCount,
        passedCount: run.passedCount,
        failedCount: run.failedCount
      };
      set((state) => ({ running: false, lastRun: run, selectedRun: run, history: [summary, ...state.history] }));
      return run;
    } catch (error) {
      set({ running: false, error: error instanceof Error ? error.message : "Failed to run tests" });
      throw error;
    }
  },

  loadRun: async (projectSlug, runId) => {
    set({ loading: true, error: null });
    try {
      const run = await testRunsApi.get(projectSlug, runId);
      set({ selectedRun: run, loading: false });
    } catch (error) {
      set({ loading: false, error: error instanceof Error ? error.message : "Failed to load run" });
    }
  }
}));
