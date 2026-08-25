import { create } from "zustand";
import { stressRunsApi, subscribeToStressEvents } from "../services/stressRunsApi";
import type { StressMetricsSnapshot, StressRunDetail, StressRunSummary } from "../models/stressTest";

interface StressRunsState {
  history: StressRunSummary[];
  activeRun: StressRunSummary | null;
  snapshots: StressMetricsSnapshot[];
  selectedRun: StressRunDetail | null;
  loading: boolean;
  error: string | null;
  unsubscribe: (() => void) | null;

  loadHistory: (projectSlug: string) => Promise<void>;
  startRun: (projectSlug: string, stressConfigId: string, config: { id: string; name: string; requestId: string; pattern: StressRunSummary["pattern"] }) => Promise<void>;
  stopRun: (projectSlug: string, runId: string) => Promise<void>;
  loadRun: (projectSlug: string, runId: string) => Promise<void>;
  closeLiveRun: () => void;
}

export const useStressRunsStore = create<StressRunsState>((set, get) => ({
  history: [],
  activeRun: null,
  snapshots: [],
  selectedRun: null,
  loading: false,
  error: null,
  unsubscribe: null,

  loadHistory: async (projectSlug) => {
    set({ loading: true, error: null });
    try {
      const history = await stressRunsApi.listHistory(projectSlug);
      set({ history, loading: false });
    } catch (error) {
      set({ loading: false, error: error instanceof Error ? error.message : "Failed to load run history" });
    }
  },

  startRun: async (projectSlug, stressConfigId, config) => {
    get().closeLiveRun();
    set({ error: null, snapshots: [] });
    try {
      const { runId } = await stressRunsApi.start(projectSlug, stressConfigId);
      const placeholder: StressRunSummary = {
        id: runId,
        projectSlug,
        stressConfigId: config.id,
        stressConfigName: config.name,
        requestId: config.requestId,
        pattern: config.pattern,
        status: "running",
        startedAt: new Date().toISOString(),
        finishedAt: null,
        totalCount: 0,
        errorCount: 0,
        rpsAvg: null,
        p50Ms: null,
        p95Ms: null,
        p99Ms: null,
        maxConcurrencyReached: 0,
        alertTriggered: false
      };
      set({ activeRun: placeholder });

      const unsubscribe = subscribeToStressEvents(projectSlug, runId, (event) => {
        if (event.type === "snapshot") {
          set((state) => {
            const current = state.activeRun;
            if (!current || current.id !== runId) {
              return state;
            }
            const addedErrors = Math.round((event.snapshot.requestCount * event.snapshot.errorRatePercent) / 100);
            return {
              snapshots: [...state.snapshots, event.snapshot],
              activeRun: {
                ...current,
                totalCount: current.totalCount + event.snapshot.requestCount,
                errorCount: current.errorCount + addedErrors,
                maxConcurrencyReached: Math.max(current.maxConcurrencyReached, event.snapshot.activeConcurrency),
                p50Ms: event.snapshot.p50Ms,
                p95Ms: event.snapshot.p95Ms,
                p99Ms: event.snapshot.p99Ms
              }
            };
          });
        } else if (event.type === "finished") {
          set((state) => ({
            activeRun: event.summary,
            history: [event.summary, ...state.history.filter((r) => r.id !== event.summary.id)]
          }));
        } else if (event.type === "error") {
          set({ error: event.message });
        }
      });
      set({ unsubscribe });
    } catch (error) {
      set({ error: error instanceof Error ? error.message : "Failed to start run" });
      throw error;
    }
  },

  stopRun: async (projectSlug, runId) => {
    try {
      await stressRunsApi.stop(projectSlug, runId);
    } catch (error) {
      set({ error: error instanceof Error ? error.message : "Failed to stop run" });
      throw error;
    }
  },

  loadRun: async (projectSlug, runId) => {
    set({ loading: true, error: null });
    try {
      const run = await stressRunsApi.get(projectSlug, runId);
      set({ selectedRun: run, loading: false });
    } catch (error) {
      set({ loading: false, error: error instanceof Error ? error.message : "Failed to load run" });
    }
  },

  closeLiveRun: () => {
    const { unsubscribe } = get();
    unsubscribe?.();
    set({ unsubscribe: null });
  }
}));
