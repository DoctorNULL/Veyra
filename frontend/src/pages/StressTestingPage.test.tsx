import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StressTestingPage } from "./StressTestingPage";
import { Toaster } from "../components/Toaster";
import { useProjectStore } from "../stores/projectStore";
import { useRequestsStore } from "../stores/requestsStore";
import { useStressConfigsStore } from "../stores/stressConfigsStore";
import { useStressRunsStore } from "../stores/stressRunsStore";
import { stressConfigsApi } from "../services/stressConfigsApi";
import { stressRunsApi, subscribeToStressEvents } from "../services/stressRunsApi";
import { requestsApi } from "../services/requestsApi";
import { categoriesApi } from "../services/categoriesApi";
import { apiClient } from "../services/api";
import type { ProjectSummary } from "../models/project";
import type { RequestDefinition } from "../models/request";
import type { StressConfig } from "../models/stressTest";

vi.mock("../services/stressConfigsApi", () => ({
  stressConfigsApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() }
}));
vi.mock("../services/stressRunsApi", () => ({
  stressRunsApi: {
    start: vi.fn(),
    stop: vi.fn(),
    listHistory: vi.fn(),
    get: vi.fn(),
    resultsCsvUrl: vi.fn(() => "/csv"),
    resultsJsonUrl: vi.fn(() => "/json")
  },
  subscribeToStressEvents: vi.fn(() => vi.fn())
}));
vi.mock("../services/requestsApi", () => ({
  requestsApi: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), duplicate: vi.fn() }
}));
vi.mock("../services/categoriesApi", () => ({
  categoriesApi: { list: vi.fn(), create: vi.fn(), rename: vi.fn(), remove: vi.fn() }
}));
vi.mock("../services/api", () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() }
}));

const stressConfigsMock = vi.mocked(stressConfigsApi);
const stressRunsMock = vi.mocked(stressRunsApi);
const subscribeMock = vi.mocked(subscribeToStressEvents);
const requestsMock = vi.mocked(requestsApi);
const categoriesMock = vi.mocked(categoriesApi);
const apiClientMock = vi.mocked(apiClient);

function project(): ProjectSummary {
  return {
    id: "p1",
    slug: "demo",
    name: "Demo",
    description: "",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    counts: { requests: 1, variables: 0, environments: 0, testCases: 0, stressConfigurations: 0 }
  };
}

function req(): RequestDefinition {
  return {
    id: "req-1",
    categoryId: null,
    name: "Get widget",
    description: "",
    method: "GET",
    baseUrl: "https://api.example.com",
    route: "/widget",
    headers: [],
    queryParams: [],
    pathParams: [],
    body: { mode: "none" },
    validResponseExample: null,
    extractionRules: [],
    expectedResponseTimeMs: 1000,
    computationalPower: "mid",
    destructiveness: "safe",
    verifyTls: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z"
  };
}

function config(overrides: Partial<StressConfig> = {}): StressConfig {
  return {
    id: "cfg-1",
    requestId: "req-1",
    name: "Load test",
    pattern: { type: "constant", concurrency: 5, durationSec: 30 },
    alertRules: { maxErrorRatePercent: null, maxP99LatencyMs: null },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <StressTestingPage />
      <Toaster />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useProjectStore.setState({ projects: [project()], failed: [], loading: false, error: null, activeSlug: "demo" });
  useRequestsStore.setState({
    projectSlug: null,
    requests: [],
    categories: [],
    loading: false,
    error: null,
    selectedRequestId: null
  });
  useStressConfigsStore.setState({ projectSlug: null, stressConfigs: [], loading: false, error: null });
  useStressRunsStore.setState({
    history: [],
    activeRun: null,
    snapshots: [],
    selectedRun: null,
    loading: false,
    error: null,
    unsubscribe: null
  });
  requestsMock.list.mockResolvedValue([req()]);
  categoriesMock.list.mockResolvedValue([]);
  stressConfigsMock.list.mockResolvedValue([]);
  stressRunsMock.listHistory.mockResolvedValue([]);
  apiClientMock.get.mockResolvedValue([]);
});

describe("StressTestingPage", () => {
  it("shows an empty-project state with no active project", () => {
    useProjectStore.setState({ activeSlug: null });
    renderPage();
    expect(screen.getByText("No project open")).toBeInTheDocument();
  });

  it("prompts to create a request first when none exist", async () => {
    requestsMock.list.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText(/No requests yet/)).toBeInTheDocument();
  });

  it("lists a request and its stress configs", async () => {
    stressConfigsMock.list.mockResolvedValue([config()]);
    renderPage();

    expect(await screen.findByText("Get widget")).toBeInTheDocument();
    expect(await screen.findByText("Load test")).toBeInTheDocument();
  });

  it("creates a stress config via a prompt", async () => {
    const user = userEvent.setup();
    vi.spyOn(window, "prompt").mockReturnValue("New load test");
    stressConfigsMock.create.mockResolvedValue(config({ id: "cfg-2", name: "New load test" }));
    renderPage();

    await user.click(await screen.findByText("+ New"));

    await waitFor(() =>
      expect(stressConfigsMock.create).toHaveBeenCalledWith(
        "demo",
        expect.objectContaining({ requestId: "req-1", name: "New load test" })
      )
    );
  });

  it("starts a run and subscribes to live events", async () => {
    const user = userEvent.setup();
    stressConfigsMock.list.mockResolvedValue([config()]);
    stressRunsMock.start.mockResolvedValue({ runId: "run-1" });
    renderPage();

    await user.click(await screen.findByText("Load test"));
    await user.click(await screen.findByRole("button", { name: "Start Run" }));

    await waitFor(() => expect(stressRunsMock.start).toHaveBeenCalledWith("demo", "cfg-1"));
    expect(subscribeMock).toHaveBeenCalledWith("demo", "run-1", expect.any(Function));
  });

  it("shows run history and loads a past run's detail", async () => {
    const user = userEvent.setup();
    stressRunsMock.listHistory.mockResolvedValue([
      {
        id: "run-1",
        projectSlug: "demo",
        stressConfigId: "cfg-1",
        stressConfigName: "Load test",
        requestId: "req-1",
        pattern: { type: "constant", concurrency: 5, durationSec: 30 },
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
        alertTriggered: false
      }
    ]);
    stressRunsMock.get.mockResolvedValue({
      id: "run-1",
      projectSlug: "demo",
      stressConfigId: "cfg-1",
      stressConfigName: "Load test",
      requestId: "req-1",
      pattern: { type: "constant", concurrency: 5, durationSec: 30 },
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
      metrics: []
    });
    renderPage();
    await user.click(await screen.findByRole("button", { name: "View" }));

    await waitFor(() => expect(stressRunsMock.get).toHaveBeenCalledWith("demo", "run-1"));
    expect(await screen.findByText(/Run detail/)).toBeInTheDocument();
  });

  it("switches to Error Analysis tab and shows error breakdown", async () => {
    const user = userEvent.setup();
    stressRunsMock.listHistory.mockResolvedValue([
      {
        id: "run-err-1",
        projectSlug: "demo",
        stressConfigId: "cfg-1",
        stressConfigName: "Load test",
        requestId: "req-1",
        pattern: { type: "constant", concurrency: 5, durationSec: 30 },
        status: "completed",
        startedAt: "2026-01-01T00:00:00.000Z",
        finishedAt: "2026-01-01T00:00:30.000Z",
        totalCount: 50,
        errorCount: 10,
        rpsAvg: 2.5,
        p50Ms: 15,
        p95Ms: 40,
        p99Ms: 120,
        maxConcurrencyReached: 5,
        alertTriggered: true
      }
    ]);
    stressRunsMock.get.mockResolvedValue({
      id: "run-err-1",
      projectSlug: "demo",
      stressConfigId: "cfg-1",
      stressConfigName: "Load test",
      requestId: "req-1",
      pattern: { type: "constant", concurrency: 5, durationSec: 30 },
      status: "completed",
      startedAt: "2026-01-01T00:00:00.000Z",
      finishedAt: "2026-01-01T00:00:30.000Z",
      totalCount: 50,
      errorCount: 10,
      rpsAvg: 2.5,
      p50Ms: 15,
      p95Ms: 40,
      p99Ms: 120,
      maxConcurrencyReached: 5,
      alertTriggered: true,
      metrics: [
        { elapsedSec: 1, activeConcurrency: 2, requestCount: 10, rps: 10, p50Ms: 10, p95Ms: 20, p99Ms: 20, errorRatePercent: 0, errorCount: 0 },
        { elapsedSec: 2, activeConcurrency: 5, requestCount: 20, rps: 20, p50Ms: 25, p95Ms: 50, p99Ms: 80, errorRatePercent: 50, errorCount: 10 }
      ]
    });
    apiClientMock.get.mockResolvedValue([
      { sequence: 1, ok: false, statusCode: 500, timingMs: 120, errorType: null, errorMessage: "Database connection failed" },
      { sequence: 2, ok: false, statusCode: 500, timingMs: 130, errorType: null, errorMessage: "Database connection failed" }
    ]);

    renderPage();

    await user.click(await screen.findByRole("button", { name: "View" }));
    await waitFor(() => expect(stressRunsMock.get).toHaveBeenCalledWith("demo", "run-err-1"));

    // Click Error Analysis tab
    const errorTabs = await screen.findAllByRole("button", { name: /Error Analysis/ });
    await user.click(errorTabs[0]);

    expect(await screen.findByText(/Stress Degradation Diagnostic/)).toBeInTheDocument();
    expect(screen.getByText("Database connection failed")).toBeInTheDocument();
  });
});

