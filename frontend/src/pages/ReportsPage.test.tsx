import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ReportsPage } from "./ReportsPage";
import { Toaster } from "../components/Toaster";
import { useProjectStore } from "../stores/projectStore";
import { useTestRunsStore } from "../stores/testRunsStore";
import { useStressRunsStore } from "../stores/stressRunsStore";
import { useReportsStore } from "../stores/reportsStore";
import { useSettingsStore } from "../stores/settingsStore";
import { testRunsApi } from "../services/testRunsApi";
import { stressRunsApi } from "../services/stressRunsApi";
import { reportsApi } from "../services/reportsApi";
import { projectsApi } from "../services/projectsApi";
import type { Project, ProjectSummary } from "../models/project";
import type { TestRunSummary } from "../models/testRun";
import type { StressRunSummary } from "../models/stressTest";
import type { ArchivedReportMeta } from "../models/report";

vi.mock("../services/testRunsApi", () => ({
  testRunsApi: { run: vi.fn(), listHistory: vi.fn(), get: vi.fn() }
}));
vi.mock("../services/stressRunsApi", () => ({
  stressRunsApi: {
    start: vi.fn(),
    stop: vi.fn(),
    listHistory: vi.fn(),
    get: vi.fn(),
    resultsCsvUrl: vi.fn(() => "/csv"),
    resultsJsonUrl: vi.fn(() => "/json"),
    trend: vi.fn()
  },
  subscribeToStressEvents: vi.fn(() => vi.fn())
}));
vi.mock("../services/reportsApi", () => ({
  reportsApi: {
    viewUrl: vi.fn((slug: string, runType: string, runId: string, format: string) => `/${runType}/${runId}.${format}`),
    archive: vi.fn(),
    listArchived: vi.fn(),
    archivedUrl: vi.fn(() => "/archive/file.html")
  }
}));
vi.mock("../services/projectsApi", () => ({
  projectsApi: { get: vi.fn() }
}));

const testRunsMock = vi.mocked(testRunsApi);
const stressRunsMock = vi.mocked(stressRunsApi);
const reportsMock = vi.mocked(reportsApi);
const projectsMock = vi.mocked(projectsApi);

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

function testRun(): TestRunSummary {
  return {
    id: "run-1",
    projectSlug: "demo",
    startedAt: "2026-01-01T00:00:00.000Z",
    finishedAt: "2026-01-01T00:00:01.000Z",
    totalCount: 2,
    passedCount: 1,
    failedCount: 1
  };
}

function stressRun(): StressRunSummary {
  return {
    id: "run-2",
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
    alertTriggered: false
  };
}

function fullProject(): Project {
  return {
    ...project(),
    schemaVersion: 1,
    settings: {
      defaultExpectedResponseTimeMs: 1000,
      requestTimeoutMs: 30_000,
      followRedirects: true,
      verifyTls: true,
      defaultHeaders: [],
      defaultExportFormat: "html"
    },
    categories: [],
    requests: [],
    variables: [],
    environments: [],
    activeEnvironmentId: null,
    authentication: null,
    cookies: [],
    testCases: [],
    stressConfigurations: []
  };
}

function archived(): ArchivedReportMeta {
  return {
    filename: "test-run-1-123.html",
    runType: "test",
    runId: "run-1",
    format: "html",
    size: 1024,
    createdAt: "2026-01-01T00:00:00.000Z"
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <ReportsPage />
      <Toaster />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useProjectStore.setState({ projects: [project()], failed: [], loading: false, error: null, activeSlug: "demo" });
  useTestRunsStore.setState({ history: [], lastRun: null, selectedRun: null, running: false, loading: false, error: null });
  useStressRunsStore.setState({
    history: [],
    activeRun: null,
    snapshots: [],
    selectedRun: null,
    loading: false,
    error: null,
    unsubscribe: null
  });
  useReportsStore.setState({ archived: [], loading: false, archiving: false, error: null });
  useSettingsStore.setState({ projectSlug: null, settings: null, loading: false, error: null });
  testRunsMock.listHistory.mockResolvedValue([]);
  stressRunsMock.listHistory.mockResolvedValue([]);
  reportsMock.listArchived.mockResolvedValue([]);
  projectsMock.get.mockResolvedValue(fullProject());
});

describe("ReportsPage", () => {
  it("shows an empty-project state with no active project", () => {
    useProjectStore.setState({ activeSlug: null });
    renderPage();
    expect(screen.getByText("No project open")).toBeInTheDocument();
  });

  it("lists test run and stress run history with export links", async () => {
    testRunsMock.listHistory.mockResolvedValue([testRun()]);
    stressRunsMock.listHistory.mockResolvedValue([stressRun()]);
    renderPage();

    expect(await screen.findByText("Load test")).toBeInTheDocument();
    expect(screen.getAllByText("View HTML")).toHaveLength(2);
  });

  it("archives a report and refreshes the archived list", async () => {
    const user = userEvent.setup();
    testRunsMock.listHistory.mockResolvedValue([testRun()]);
    reportsMock.archive.mockResolvedValue(archived());
    renderPage();

    await user.click((await screen.findAllByText("Archive (HTML)"))[0]);

    await waitFor(() => expect(reportsMock.archive).toHaveBeenCalledWith("demo", "test", "run-1", "html"));
  });

  it("shows archived reports with an open link", async () => {
    reportsMock.listArchived.mockResolvedValue([archived()]);
    renderPage();

    expect(await screen.findByText("test-run-1-123.html")).toBeInTheDocument();
  });
});
