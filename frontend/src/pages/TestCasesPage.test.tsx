import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TestCasesPage } from "./TestCasesPage";
import { Toaster } from "../components/Toaster";
import { useProjectStore } from "../stores/projectStore";
import { useRequestsStore } from "../stores/requestsStore";
import { useTestCasesStore } from "../stores/testCasesStore";
import { testCasesApi } from "../services/testCasesApi";
import { requestsApi } from "../services/requestsApi";
import { categoriesApi } from "../services/categoriesApi";
import type { ProjectSummary } from "../models/project";
import type { RequestDefinition } from "../models/request";
import type { TestCase } from "../models/testCase";

vi.mock("../services/testCasesApi", () => ({
  testCasesApi: { list: vi.fn(), create: vi.fn(), generate: vi.fn(), update: vi.fn(), remove: vi.fn(), clear: vi.fn() }
}));
vi.mock("../services/requestsApi", () => ({
  requestsApi: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), duplicate: vi.fn() }
}));
vi.mock("../services/categoriesApi", () => ({
  categoriesApi: { list: vi.fn(), create: vi.fn(), rename: vi.fn(), remove: vi.fn() }
}));

const testCasesMock = vi.mocked(testCasesApi);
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
    counts: { requests: 1, variables: 0, environments: 0, testCases: 0, stressConfigurations: 0 }
  };
}

function req(overrides: Partial<RequestDefinition> = {}): RequestDefinition {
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
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides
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

function renderPage() {
  return render(
    <MemoryRouter>
      <TestCasesPage />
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
  requestsMock.list.mockResolvedValue([req()]);
  categoriesMock.list.mockResolvedValue([]);
  testCasesMock.list.mockResolvedValue([]);
});

describe("TestCasesPage", () => {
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

  it("lists a request and its test cases", async () => {
    testCasesMock.list.mockResolvedValue([testCase()]);
    renderPage();

    expect(await screen.findByText("Get widget")).toBeInTheDocument();
    expect(await screen.findByText("Status is 200")).toBeInTheDocument();
  });

  it("generates test cases from a request's valid response example", async () => {
    const user = userEvent.setup();
    requestsMock.list.mockResolvedValue([
      req({
        validResponseExample: { expectedStatusCode: 200, expectedContentType: "application/json", body: "{}" }
      })
    ]);
    testCasesMock.generate.mockResolvedValue([testCase({ source: "generated" })]);
    renderPage();

    await user.click(await screen.findByText("Generate"));

    await waitFor(() => expect(testCasesMock.generate).toHaveBeenCalledWith("demo", "req-1"));
    expect(await screen.findByText("Status is 200")).toBeInTheDocument();
  });

  it("creates a manual test case via a prompt", async () => {
    const user = userEvent.setup();
    vi.spyOn(window, "prompt").mockReturnValue("New case");
    testCasesMock.create.mockResolvedValue(testCase({ id: "tc-2", name: "New case" }));
    renderPage();

    await user.click(await screen.findByText("+ New"));

    await waitFor(() =>
      expect(testCasesMock.create).toHaveBeenCalledWith(
        "demo",
        expect.objectContaining({ requestId: "req-1", name: "New case" })
      )
    );
  });

  it("deletes the selected test case after confirmation", async () => {
    const user = userEvent.setup();
    testCasesMock.list.mockResolvedValue([testCase()]);
    testCasesMock.remove.mockResolvedValue(undefined);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();

    await screen.findByText("Status is 200");
    await user.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(testCasesMock.remove).toHaveBeenCalledWith("demo", "tc-1"));
  });

  it("opens auto-generate modal and batch creates test cases for all requests", async () => {
    const user = userEvent.setup();
    let counter = 1;
    testCasesMock.create.mockImplementation(async (_slug, input) =>
      testCase({ id: `tc-gen-${counter++}`, name: input.name })
    );
    renderPage();

    await screen.findByText("Get widget");
    await user.click(screen.getByRole("button", { name: /Auto-Generate Tests/i }));

    expect(screen.getByRole("dialog", { name: "Auto-Generate Test Cases" })).toBeInTheDocument();

    const generateSubmitBtn = screen.getByRole("button", { name: /Generate \d+ Tests?/i });
    await user.click(generateSubmitBtn);

    await waitFor(() =>
      expect(testCasesMock.create).toHaveBeenCalledWith(
        "demo",
        expect.objectContaining({
          requestId: "req-1",
          name: expect.stringContaining("Get widget")
        })
      )
    );
  });

  it("clears all test cases when Clear All Tests in header is clicked", async () => {
    const user = userEvent.setup();
    testCasesMock.list.mockResolvedValue([testCase()]);
    testCasesMock.clear.mockResolvedValue({ deletedCount: 1 });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();

    const clearAllBtn = await screen.findByRole("button", { name: "Clear All Tests" });
    await user.click(clearAllBtn);

    await waitFor(() => expect(testCasesMock.clear).toHaveBeenCalledWith("demo", undefined));
    expect(await screen.findByText("Cleared all 1 test cases")).toBeInTheDocument();
  });

  it("clears test cases for a specific request when Clear button in card is clicked", async () => {
    const user = userEvent.setup();
    testCasesMock.list.mockResolvedValue([testCase()]);
    testCasesMock.clear.mockResolvedValue({ deletedCount: 1 });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();

    const clearBtn = await screen.findByRole("button", { name: "Clear" });
    await user.click(clearBtn);

    await waitFor(() => expect(testCasesMock.clear).toHaveBeenCalledWith("demo", { requestId: "req-1" }));
    expect(await screen.findByText(/Cleared 1 test cases? for "Get widget"/)).toBeInTheDocument();
  });

  it("clears test cases for a category when Clear All in category header is clicked", async () => {
    const user = userEvent.setup();
    categoriesMock.list.mockResolvedValue([
      { id: "cat-1", name: "Auth", parentId: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }
    ]);
    requestsMock.list.mockResolvedValue([req({ categoryId: "cat-1" })]);
    testCasesMock.list.mockResolvedValue([testCase()]);
    testCasesMock.clear.mockResolvedValue({ deletedCount: 1 });
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();

    const clearCategoryBtn = await screen.findByRole("button", { name: "Clear All" });
    await user.click(clearCategoryBtn);

    await waitFor(() => expect(testCasesMock.clear).toHaveBeenCalledWith("demo", { categoryId: "cat-1" }));
    expect(await screen.findByText(/Cleared 1 test cases? in "Auth"/)).toBeInTheDocument();
  });
});

