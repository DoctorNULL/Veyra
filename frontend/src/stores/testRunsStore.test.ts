import { beforeEach, describe, expect, it, vi } from "vitest";
import { useTestRunsStore } from "./testRunsStore";
import { testRunsApi } from "../services/testRunsApi";
import type { TestRunDetail } from "../models/testRun";

vi.mock("../services/testRunsApi", () => ({
  testRunsApi: { run: vi.fn(), listHistory: vi.fn(), get: vi.fn() }
}));

const testRunsMock = vi.mocked(testRunsApi);

function run(overrides: Partial<TestRunDetail> = {}): TestRunDetail {
  return {
    id: "run-1",
    projectSlug: "demo",
    startedAt: "2026-01-01T00:00:00.000Z",
    finishedAt: "2026-01-01T00:00:01.000Z",
    totalCount: 1,
    passedCount: 1,
    failedCount: 0,
    results: [
      {
        id: "result-1",
        runId: "run-1",
        testCaseId: "tc-1",
        requestId: "req-1",
        testCaseName: "Status is 200",
        passed: true,
        statusCode: 200,
        timingMs: 42,
        errorMessage: null,
        assertions: [{ assertionId: "a1", type: "status_code_equals", passed: true }],
        createdAt: "2026-01-01T00:00:01.000Z"
      }
    ],
    ...overrides
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  useTestRunsStore.setState({ history: [], lastRun: null, selectedRun: null, running: false, loading: false, error: null });
});

describe("loadHistory", () => {
  it("loads run history", async () => {
    testRunsMock.listHistory.mockResolvedValue([run()]);

    await useTestRunsStore.getState().loadHistory("demo");

    expect(useTestRunsStore.getState().history).toHaveLength(1);
  });

  it("surfaces a load failure without throwing", async () => {
    testRunsMock.listHistory.mockRejectedValue(new Error("network down"));

    await useTestRunsStore.getState().loadHistory("demo");

    expect(useTestRunsStore.getState().error).toBe("network down");
  });
});

describe("runBatch", () => {
  it("sets lastRun/selectedRun and prepends the history entry", async () => {
    testRunsMock.run.mockResolvedValue(run());

    const result = await useTestRunsStore.getState().runBatch("demo", ["tc-1"]);

    expect(result.id).toBe("run-1");
    const state = useTestRunsStore.getState();
    expect(state.lastRun?.id).toBe("run-1");
    expect(state.selectedRun?.id).toBe("run-1");
    expect(state.history[0].id).toBe("run-1");
    expect(state.running).toBe(false);
  });

  it("surfaces a run failure and rethrows", async () => {
    testRunsMock.run.mockRejectedValue(new Error("no test cases selected"));

    await expect(useTestRunsStore.getState().runBatch("demo", [])).rejects.toThrow("no test cases selected");
    expect(useTestRunsStore.getState().error).toBe("no test cases selected");
    expect(useTestRunsStore.getState().running).toBe(false);
  });
});

describe("loadRun", () => {
  it("loads and stores a specific run's detail", async () => {
    testRunsMock.get.mockResolvedValue(run());

    await useTestRunsStore.getState().loadRun("demo", "run-1");

    expect(useTestRunsStore.getState().selectedRun?.results).toHaveLength(1);
  });
});
