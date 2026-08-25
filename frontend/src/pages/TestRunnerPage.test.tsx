import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TestRunnerPage } from "./TestRunnerPage";
import { Toaster } from "../components/Toaster";
import { useProjectStore } from "../stores/projectStore";
import { useRequestsStore } from "../stores/requestsStore";
import { useTestCasesStore } from "../stores/testCasesStore";
import { useTestRunsStore } from "../stores/testRunsStore";
import { testCasesApi } from "../services/testCasesApi";
import { testRunsApi } from "../services/testRunsApi";
import { requestsApi } from "../services/requestsApi";
import { categoriesApi } from "../services/categoriesApi";
import type { ProjectSummary } from "../models/project";
import type { RequestDefinition } from "../models/request";
import type { TestCase } from "../models/testCase";
import type { TestRunDetail } from "../models/testRun";

vi.mock("../services/testCasesApi", () => ({
  testCasesApi: { list: vi.fn(), create: vi.fn(), generate: vi.fn(), update: vi.fn(), remove: vi.fn() }
}));
vi.mock("../services/testRunsApi", () => ({
  testRunsApi: { run: vi.fn(), listHistory: vi.fn(), get: vi.fn() }
}));
vi.mock("../services/requestsApi", () => ({
  requestsApi: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), duplicate: vi.fn() }
}));
vi.mock("../services/categoriesApi", () => ({
  categoriesApi: { list: vi.fn(), create: vi.fn(), rename: vi.fn(), remove: vi.fn() }
}));

const testCasesMock = vi.mocked(testCasesApi);
const testRunsMock = vi.mocked(testRunsApi);
const requestsMock = vi.mocked(requestsApi);
const categoriesMock = vi.mocked(categoriesApi);

function project(): ProjectSummary {
  return {
    id: "p1",
    slug: "demo",
    name: "Demo",
    description: "",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    counts: { requests: 1, variables: 0, environments: 0, testCases: 1, stressConfigurations: 0 }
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

function testCase(overrides: Partial<TestCase> = {}): TestCase {
  return {
    id: "tc-1",
    requestId: "req-1",
    name: "Status is 200",
    description: "",
    source: "manual",
    enabled: true,
    assertions: [{ id: "a1", type: "status_code_equals", expectedStatusCode: 200 }],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides
  };
}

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
        timingMs: 12,
        errorMessage: null,
        assertions: [{ assertionId: "a1", type: "status_code_equals", passed: true }],
        createdAt: "2026-01-01T00:00:01.000Z"
      }
    ],
    ...overrides
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <TestRunnerPage />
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
  useTestCasesStore.setState({ projectSlug: null, testCases: [], loading: false, error: null });
  useTestRunsStore.setState({ history: [], lastRun: null, selectedRun: null, running: false, loading: false, error: null });
  requestsMock.list.mockResolvedValue([req()]);
  categoriesMock.list.mockResolvedValue([]);
  testCasesMock.list.mockResolvedValue([]);
  testRunsMock.listHistory.mockResolvedValue([]);
});

describe("TestRunnerPage", () => {
  it("shows an empty-project state with no active project", () => {
    useProjectStore.setState({ activeSlug: null });
    renderPage();
    expect(screen.getByText("No project open")).toBeInTheDocument();
  });

  it("prompts to add or enable test cases when none are enabled", async () => {
    renderPage();
    expect(await screen.findByText(/No enabled test cases yet/)).toBeInTheDocument();
  });

  it("lists enabled test cases with their request name", async () => {
    testCasesMock.list.mockResolvedValue([testCase()]);
    renderPage();

    expect(await screen.findByText("Status is 200")).toBeInTheDocument();
    expect(await screen.findByText(/Get widget/)).toBeInTheDocument();
  });

  it("runs the selected test cases and shows pass/fail results", async () => {
    const user = userEvent.setup();
    testCasesMock.list.mockResolvedValue([testCase()]);
    testRunsMock.run.mockResolvedValue(run());
    renderPage();

    await screen.findByText("Status is 200");
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /Run selected/ }));

    await waitFor(() => expect(testRunsMock.run).toHaveBeenCalledWith("demo", ["tc-1"]));
    expect(await screen.findByText("✓ passed")).toBeInTheDocument();
  });

  it("shows run history and loads a past run's detail", async () => {
    const user = userEvent.setup();
    testRunsMock.listHistory.mockResolvedValue([
      { id: "run-1", projectSlug: "demo", startedAt: "2026-01-01T00:00:00.000Z", finishedAt: "2026-01-01T00:00:01.000Z", totalCount: 1, passedCount: 1, failedCount: 0 }
    ]);
    testRunsMock.get.mockResolvedValue(run());
    renderPage();

    await user.click(await screen.findByRole("button", { name: "View" }));

    await waitFor(() => expect(testRunsMock.get).toHaveBeenCalledWith("demo", "run-1"));
    expect(await screen.findByText(/Run detail/)).toBeInTheDocument();
  });
});
