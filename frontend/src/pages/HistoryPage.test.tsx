import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HistoryPage } from "./HistoryPage";
import { useProjectStore } from "../stores/projectStore";
import { useTestRunsStore } from "../stores/testRunsStore";
import { useStressConfigsStore } from "../stores/stressConfigsStore";
import { testRunsApi } from "../services/testRunsApi";
import { stressConfigsApi } from "../services/stressConfigsApi";
import { stressRunsApi } from "../services/stressRunsApi";
import type { ProjectSummary } from "../models/project";
import type { TestRunSummary } from "../models/testRun";
import type { StressConfig, StressRunSummary, StressTrendResult } from "../models/stressTest";

vi.mock("../services/testRunsApi", () => ({
  testRunsApi: { run: vi.fn(), listHistory: vi.fn(), get: vi.fn() }
}));
vi.mock("../services/stressConfigsApi", () => ({
  stressConfigsApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() }
}));
vi.mock("../services/stressRunsApi", () => ({
  stressRunsApi: {
    start: vi.fn(),
    stop: vi.fn(),
    listHistory: vi.fn(),
    get: vi.fn(),
    resultsCsvUrl: vi.fn(),
    resultsJsonUrl: vi.fn(),
    trend: vi.fn()
  },
  subscribeToStressEvents: vi.fn(() => vi.fn())
}));

const testRunsMock = vi.mocked(testRunsApi);
const stressConfigsMock = vi.mocked(stressConfigsApi);
const stressRunsMock = vi.mocked(stressRunsApi);

function project(): ProjectSummary {
  return {
    id: "p1",
    slug: "demo",
    name: "Demo",
    description: "",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    counts: { requests: 1, variables: 0, environments: 0, testCases: 0, stressConfigurations: 1 }
  };
}

function testRun(overrides: Partial<TestRunSummary> = {}): TestRunSummary {
  return {
    id: "run-1",
    projectSlug: "demo",
    startedAt: "2026-01-01T00:00:00.000Z",
    finishedAt: "2026-01-01T00:00:01.000Z",
    totalCount: 2,
    passedCount: 2,
    failedCount: 0,
    ...overrides
  };
}

function config(): StressConfig {
  return {
    id: "cfg-1",
    requestId: "req-1",
    name: "Load test",
    pattern: { type: "constant", concurrency: 5, durationSec: 30 },
    alertRules: { maxErrorRatePercent: null, maxP99LatencyMs: null },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z"
  };
}

function stressRun(overrides: Partial<StressRunSummary> = {}): StressRunSummary {
  return {
    id: "run-a",
    projectSlug: "demo",
    stressConfigId: "cfg-1",
    stressConfigName: "Load test",
    requestId: "req-1",
    pattern: { type: "constant", concurrency: 5, durationSec: 30 },
    status: "completed",
    startedAt: "2026-01-01T00:00:00.000Z",
    finishedAt: "2026-01-01T00:00:10.000Z",
    totalCount: 10,
    errorCount: 0,
    rpsAvg: 1,
    p50Ms: 10,
    p95Ms: 20,
    p99Ms: 30,
    maxConcurrencyReached: 5,
    alertTriggered: false,
    ...overrides
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <HistoryPage />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useProjectStore.setState({ projects: [project()], failed: [], loading: false, error: null, activeSlug: "demo" });
  useTestRunsStore.setState({ history: [], lastRun: null, selectedRun: null, running: false, loading: false, error: null });
  useStressConfigsStore.setState({ projectSlug: null, stressConfigs: [], loading: false, error: null });
  testRunsMock.listHistory.mockResolvedValue([]);
  stressConfigsMock.list.mockResolvedValue([]);
  stressRunsMock.trend.mockResolvedValue({ runs: [], p99Degraded: false });
});

describe("HistoryPage", () => {
  it("shows an empty-project state with no active project", () => {
    useProjectStore.setState({ activeSlug: null });
    renderPage();
    expect(screen.getByText("No project open")).toBeInTheDocument();
  });

  it("selecting two test runs shows a side-by-side comparison", async () => {
    const user = userEvent.setup();
    testRunsMock.listHistory.mockResolvedValue([testRun({ id: "run-1" }), testRun({ id: "run-2", passedCount: 1, failedCount: 1 })]);
    renderPage();

    const checkboxes = await screen.findAllByRole("checkbox");
    await user.click(checkboxes[0]);
    await user.click(checkboxes[1]);

    // Two "Total" stat labels appear once the comparison panel renders.
    await waitFor(() => expect(screen.getAllByText("Total")).toHaveLength(2));
  });

  it("fetches and renders trend data for the selected stress config", async () => {
    stressConfigsMock.list.mockResolvedValue([config()]);
    const trend: StressTrendResult = { runs: [stressRun()], p99Degraded: false };
    stressRunsMock.trend.mockResolvedValue(trend);
    renderPage();

    await waitFor(() => expect(stressRunsMock.trend).toHaveBeenCalledWith("demo", "cfg-1"));
  });

  it("shows a degraded badge when p99Degraded is true", async () => {
    stressConfigsMock.list.mockResolvedValue([config()]);
    stressRunsMock.trend.mockResolvedValue({ runs: [stressRun(), stressRun({ id: "run-b", p99Ms: 100 })], p99Degraded: true });
    renderPage();

    expect(await screen.findByText(/p99 latency degraded/)).toBeInTheDocument();
  });
});
