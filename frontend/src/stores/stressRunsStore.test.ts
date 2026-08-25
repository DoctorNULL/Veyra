import { beforeEach, describe, expect, it, vi } from "vitest";
import { useStressRunsStore } from "./stressRunsStore";
import { stressRunsApi, subscribeToStressEvents } from "../services/stressRunsApi";
import type { StressPattern, StressRunEvent, StressRunSummary } from "../models/stressTest";

vi.mock("../services/stressRunsApi", () => ({
  stressRunsApi: { start: vi.fn(), stop: vi.fn(), listHistory: vi.fn(), get: vi.fn(), resultsCsvUrl: vi.fn(), resultsJsonUrl: vi.fn() },
  subscribeToStressEvents: vi.fn()
}));

const stressRunsMock = vi.mocked(stressRunsApi);
const subscribeMock = vi.mocked(subscribeToStressEvents);

const pattern: StressPattern = { type: "constant", concurrency: 5, durationSec: 30 };

function summary(overrides: Partial<StressRunSummary> = {}): StressRunSummary {
  return {
    id: "run-1",
    projectSlug: "demo",
    stressConfigId: "cfg-1",
    stressConfigName: "Load test",
    requestId: "req-1",
    pattern,
    status: "completed",
    startedAt: "2026-01-01T00:00:00.000Z",
    finishedAt: "2026-01-01T00:00:30.000Z",
    totalCount: 100,
    errorCount: 0,
    rpsAvg: 3.3,
    p50Ms: 10,
    p95Ms: 20,
    p99Ms: 30,
    maxConcurrencyReached: 5,
    alertTriggered: false,
    ...overrides
  };
}

let capturedOnEvent: ((event: StressRunEvent) => void) | null = null;
const unsubscribeSpy = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  capturedOnEvent = null;
  subscribeMock.mockImplementation((_slug, _runId, onEvent) => {
    capturedOnEvent = onEvent;
    return unsubscribeSpy;
  });
  useStressRunsStore.setState({
    history: [],
    activeRun: null,
    snapshots: [],
    selectedRun: null,
    loading: false,
    error: null,
    unsubscribe: null
  });
});

describe("startRun", () => {
  it("sets a running placeholder and subscribes to live events", async () => {
    stressRunsMock.start.mockResolvedValue({ runId: "run-1" });

    await useStressRunsStore
      .getState()
      .startRun("demo", "cfg-1", { id: "cfg-1", name: "Load test", requestId: "req-1", pattern });

    const state = useStressRunsStore.getState();
    expect(state.activeRun?.id).toBe("run-1");
    expect(state.activeRun?.status).toBe("running");
    expect(subscribeMock).toHaveBeenCalledWith("demo", "run-1", expect.any(Function));
  });

  it("accumulates snapshots and running totals as snapshot events arrive", async () => {
    stressRunsMock.start.mockResolvedValue({ runId: "run-1" });
    await useStressRunsStore
      .getState()
      .startRun("demo", "cfg-1", { id: "cfg-1", name: "Load test", requestId: "req-1", pattern });

    capturedOnEvent?.({
      type: "snapshot",
      snapshot: { elapsedSec: 1, activeConcurrency: 5, requestCount: 10, rps: 10, p50Ms: 5, p95Ms: 8, p99Ms: 9, errorRatePercent: 10 }
    });

    const state = useStressRunsStore.getState();
    expect(state.snapshots).toHaveLength(1);
    expect(state.activeRun?.totalCount).toBe(10);
    expect(state.activeRun?.errorCount).toBe(1);
    expect(state.activeRun?.maxConcurrencyReached).toBe(5);
  });

  it("replaces activeRun with the final summary and prepends history on finish", async () => {
    stressRunsMock.start.mockResolvedValue({ runId: "run-1" });
    await useStressRunsStore
      .getState()
      .startRun("demo", "cfg-1", { id: "cfg-1", name: "Load test", requestId: "req-1", pattern });

    capturedOnEvent?.({ type: "finished", summary: summary() });

    const state = useStressRunsStore.getState();
    expect(state.activeRun?.status).toBe("completed");
    expect(state.history[0].id).toBe("run-1");
  });
});

describe("stopRun", () => {
  it("calls the stop endpoint", async () => {
    stressRunsMock.stop.mockResolvedValue({ stopped: true });

    await useStressRunsStore.getState().stopRun("demo", "run-1");

    expect(stressRunsMock.stop).toHaveBeenCalledWith("demo", "run-1");
  });
});

describe("loadHistory / loadRun", () => {
  it("loads run history", async () => {
    stressRunsMock.listHistory.mockResolvedValue([summary()]);

    await useStressRunsStore.getState().loadHistory("demo");

    expect(useStressRunsStore.getState().history).toHaveLength(1);
  });

  it("loads a specific run's detail", async () => {
    stressRunsMock.get.mockResolvedValue({ ...summary(), metrics: [] });

    await useStressRunsStore.getState().loadRun("demo", "run-1");

    expect(useStressRunsStore.getState().selectedRun?.id).toBe("run-1");
  });
});

describe("closeLiveRun", () => {
  it("calls the stored unsubscribe function", async () => {
    stressRunsMock.start.mockResolvedValue({ runId: "run-1" });
    await useStressRunsStore
      .getState()
      .startRun("demo", "cfg-1", { id: "cfg-1", name: "Load test", requestId: "req-1", pattern });

    useStressRunsStore.getState().closeLiveRun();

    expect(unsubscribeSpy).toHaveBeenCalled();
    expect(useStressRunsStore.getState().unsubscribe).toBeNull();
  });
});
