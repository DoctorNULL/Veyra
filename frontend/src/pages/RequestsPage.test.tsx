import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RequestsPage } from "./RequestsPage";
import { Toaster } from "../components/Toaster";
import { useProjectStore } from "../stores/projectStore";
import { useRequestsStore } from "../stores/requestsStore";
import { requestsApi } from "../services/requestsApi";
import { categoriesApi } from "../services/categoriesApi";
import { executeApi } from "../services/executeApi";
import type { ProjectSummary } from "../models/project";
import type { RequestDefinition } from "../models/request";

vi.mock("../services/requestsApi", () => ({
  requestsApi: {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    duplicate: vi.fn()
  }
}));
vi.mock("../services/categoriesApi", () => ({
  categoriesApi: { list: vi.fn(), create: vi.fn(), rename: vi.fn(), remove: vi.fn() }
}));
vi.mock("../services/executeApi", () => ({
  executeApi: { execute: vi.fn() }
}));

const requestsMock = vi.mocked(requestsApi);
const categoriesMock = vi.mocked(categoriesApi);
const executeMock = vi.mocked(executeApi);

function project(overrides: Partial<ProjectSummary> = {}): ProjectSummary {
  return {
    id: "p1",
    slug: "demo",
    name: "Demo",
    description: "",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    counts: { requests: 1, variables: 0, environments: 0, testCases: 0, stressConfigurations: 0 },
    ...overrides
  };
}

function req(overrides: Partial<RequestDefinition> = {}): RequestDefinition {
  return {
    id: "req-1",
    categoryId: null,
    name: "Get Users",
    description: "",
    method: "GET",
    baseUrl: "https://api.example.com",
    route: "/users",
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

function renderPage() {
  return render(
    <MemoryRouter>
      <RequestsPage />
      <Toaster />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useProjectStore.setState({
    projects: [],
    failed: [],
    loading: false,
    error: null,
    activeSlug: null
  });
  useRequestsStore.setState({
    projectSlug: null,
    requests: [],
    categories: [],
    loading: false,
    error: null,
    selectedRequestId: null
  });
  categoriesMock.list.mockResolvedValue([]);
  requestsMock.list.mockResolvedValue([]);
});

describe("RequestsPage without an active project", () => {
  it("prompts the user to open a project", () => {
    renderPage();
    expect(screen.getByText("No project open")).toBeInTheDocument();
  });
});

describe("RequestsPage with an active project", () => {
  function activate() {
    useProjectStore.setState({ projects: [project()], activeSlug: "demo" });
  }

  it("loads and lists requests for the active project", async () => {
    activate();
    requestsMock.list.mockResolvedValue([req()]);

    renderPage();

    expect(await screen.findByText("Get Users")).toBeInTheDocument();
    expect(requestsMock.list).toHaveBeenCalledWith("demo");
  });

  it("shows a prompt when no request is selected", async () => {
    activate();
    renderPage();

    expect(await screen.findByText(/Select a request/)).toBeInTheDocument();
  });

  it("creates a new request from the sidebar", async () => {
    const user = userEvent.setup();
    activate();
    requestsMock.create.mockResolvedValue(req({ id: "new-id", name: "New Request" }));

    renderPage();
    await user.click(await screen.findByRole("button", { name: "+ Request" }));

    await waitFor(() =>
      expect(requestsMock.create).toHaveBeenCalledWith("demo", {
        name: "New Request",
        method: "GET",
        categoryId: null
      })
    );
    expect(await screen.findByPlaceholderText("Request name")).toHaveValue("New Request");
  });

  it("selecting a request shows its editor with method and URL", async () => {
    const user = userEvent.setup();
    activate();
    requestsMock.list.mockResolvedValue([req()]);

    renderPage();
    await user.click(await screen.findByText("Get Users"));

    expect(screen.getByPlaceholderText("https://api.example.com")).toHaveValue("https://api.example.com");
    expect(screen.getByPlaceholderText("/users/{id}")).toHaveValue("/users");
  });

  it("auto-detects a path parameter typed into the route", async () => {
    const user = userEvent.setup();
    activate();
    requestsMock.list.mockResolvedValue([req()]);
    requestsMock.update.mockResolvedValue(req());

    renderPage();
    await user.click(await screen.findByText("Get Users"));

    const routeInput = screen.getByPlaceholderText("/users/{id}");
    // userEvent.type() treats bare { and } as special key-sequence syntax
    // (e.g. {enter}); {{ and }} are how you type a literal brace.
    await user.type(routeInput, "/{{id}}");

    expect(await screen.findByText("id")).toBeInTheDocument();
  });

  it("sends the request and shows the response", async () => {
    const user = userEvent.setup();
    activate();
    requestsMock.list.mockResolvedValue([req()]);
    executeMock.execute.mockResolvedValue({
      ok: true,
      request: { method: "GET", url: "https://api.example.com/users", headers: {} },
      response: { statusCode: 200, statusText: "OK", headers: {}, body: '{"ok":true}', bodySize: 11 },
      timingMs: 42
    });

    renderPage();
    await user.click(await screen.findByText("Get Users"));
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("200 OK")).toBeInTheDocument();
    expect(executeMock.execute).toHaveBeenCalledWith("demo", expect.objectContaining({ method: "GET" }));
  });

  it("sends the request with Ctrl+Enter", async () => {
    const user = userEvent.setup();
    activate();
    requestsMock.list.mockResolvedValue([req()]);
    executeMock.execute.mockResolvedValue({
      ok: true,
      request: { method: "GET", url: "https://api.example.com/users", headers: {} },
      response: { statusCode: 200, statusText: "OK", headers: {}, body: '{"ok":true}', bodySize: 11 },
      timingMs: 42
    });

    renderPage();
    await user.click(await screen.findByText("Get Users"));
    await user.keyboard("{Control>}{Enter}{/Control}");

    expect(await screen.findByText("200 OK")).toBeInTheDocument();
  });

  it("shows an engine-level failure without crashing the page", async () => {
    const user = userEvent.setup();
    activate();
    requestsMock.list.mockResolvedValue([req()]);
    executeMock.execute.mockResolvedValue({
      ok: false,
      request: { method: "GET", url: "https://api.example.com/users", headers: {} },
      error: { type: "timeout", message: "Request timed out: timeout of 2000ms exceeded" }
    });

    renderPage();
    await user.click(await screen.findByText("Get Users"));
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("Timed out")).toBeInTheDocument();
  });

  it("adds an extraction rule and includes it when sending", async () => {
    const user = userEvent.setup();
    activate();
    requestsMock.list.mockResolvedValue([req()]);
    requestsMock.update.mockResolvedValue(req());
    executeMock.execute.mockResolvedValue({
      ok: true,
      request: { method: "GET", url: "https://api.example.com/users", headers: {} },
      response: { statusCode: 200, statusText: "OK", headers: {}, body: '{"access_token":"abc"}', bodySize: 23 },
      timingMs: 10,
      extracted: [{ variableName: "ACCESS_TOKEN", jsonPath: "$.access_token", value: "abc" }]
    });

    renderPage();
    await user.click(await screen.findByText("Get Users"));
    await user.click(screen.getByRole("button", { name: "extract" }));
    await user.click(screen.getByRole("button", { name: "Add extraction rule" }));
    await user.type(screen.getByPlaceholderText("VARIABLE_NAME"), "ACCESS_TOKEN");
    await user.type(screen.getByPlaceholderText("$.access_token"), "$.access_token");
    await user.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() =>
      expect(executeMock.execute).toHaveBeenCalledWith(
        "demo",
        expect.objectContaining({
          extractionRules: [expect.objectContaining({ variableName: "ACCESS_TOKEN", jsonPath: "$.access_token" })]
        })
      )
    );
    expect(await screen.findByText(/Captured \$ACCESS_TOKEN\$/)).toBeInTheDocument();
    expect(screen.getByText("$ACCESS_TOKEN$")).toBeInTheDocument();
    expect(screen.getByText("= abc")).toBeInTheDocument();
  });

  it("shows an extraction error inline without treating the send as failed", async () => {
    const user = userEvent.setup();
    activate();
    requestsMock.list.mockResolvedValue([req({ extractionRules: [{ id: "r1", variableName: "MISSING", jsonPath: "$.nope" }] })]);
    executeMock.execute.mockResolvedValue({
      ok: true,
      request: { method: "GET", url: "https://api.example.com/users", headers: {} },
      response: { statusCode: 200, statusText: "OK", headers: {}, body: "{}", bodySize: 2 },
      timingMs: 10,
      extracted: [{ variableName: "MISSING", jsonPath: "$.nope", error: "No match found" }]
    });

    renderPage();
    await user.click(await screen.findByText("Get Users"));
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText(/Could not extract \$MISSING\$/)).toBeInTheDocument();
    expect(screen.getByText("200 OK")).toBeInTheDocument();
  });

  it("shows a successful reauthentication retry in the response pane", async () => {
    const user = userEvent.setup();
    activate();
    requestsMock.list.mockResolvedValue([req()]);
    executeMock.execute.mockResolvedValue({
      ok: true,
      request: { method: "GET", url: "https://api.example.com/users", headers: {} },
      response: { statusCode: 200, statusText: "OK", headers: {}, body: "{}", bodySize: 2 },
      timingMs: 10,
      authRetry: { attempted: true, succeeded: true, strategy: "refresh" }
    });

    renderPage();
    await user.click(await screen.findByText("Get Users"));
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText(/Refreshed via/)).toBeInTheDocument();
    expect(screen.getByText("refresh")).toBeInTheDocument();
  });

  it("shows captured cookies in the response pane", async () => {
    const user = userEvent.setup();
    activate();
    requestsMock.list.mockResolvedValue([req()]);
    executeMock.execute.mockResolvedValue({
      ok: true,
      request: { method: "GET", url: "https://api.example.com/users", headers: {} },
      response: { statusCode: 200, statusText: "OK", headers: {}, body: "{}", bodySize: 2 },
      timingMs: 10,
      cookiesCaptured: [{ name: "session", domain: "api.example.com" }]
    });

    renderPage();
    await user.click(await screen.findByText("Get Users"));
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("Cookies captured")).toBeInTheDocument();
    expect(screen.getByText("session")).toBeInTheDocument();
    expect(screen.getByText("(api.example.com)")).toBeInTheDocument();
  });

  it("deletes a request after confirmation", async () => {
    const user = userEvent.setup();
    activate();
    requestsMock.list.mockResolvedValue([req()]);
    requestsMock.remove.mockResolvedValue(undefined);
    vi.spyOn(window, "confirm").mockReturnValue(true);

    renderPage();
    await user.click(await screen.findByText("Get Users"));
    await user.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(requestsMock.remove).toHaveBeenCalledWith("demo", "req-1"));
  });

  it("creates a category from the sidebar", async () => {
    const user = userEvent.setup();
    activate();
    categoriesMock.create.mockResolvedValue({ id: "cat-1", name: "Users", createdAt: "2026-01-01T00:00:00.000Z" });
    vi.spyOn(window, "prompt").mockReturnValue("Users");

    renderPage();
    await user.click(await screen.findByRole("button", { name: "+ Category" }));

    await waitFor(() => expect(categoriesMock.create).toHaveBeenCalledWith("demo", "Users"));
    expect(await screen.findByText("Users")).toBeInTheDocument();
  });

  it("groups requests under their category", async () => {
    activate();
    categoriesMock.list.mockResolvedValue([{ id: "cat-1", name: "Users", createdAt: "2026-01-01T00:00:00.000Z" }]);
    requestsMock.list.mockResolvedValue([req({ categoryId: "cat-1" })]);

    renderPage();

    const categoryHeading = await screen.findByText("Users");
    const group = categoryHeading.closest("div")!.parentElement!;
    expect(within(group).getByText("Get Users")).toBeInTheDocument();
  });

  it("filters the sidebar by search term", async () => {
    const user = userEvent.setup();
    activate();
    requestsMock.list.mockResolvedValue([req(), req({ id: "req-2", name: "Delete User" })]);

    renderPage();
    await screen.findByText("Get Users");

    await user.type(screen.getByPlaceholderText("Search requests…"), "delete");

    expect(screen.getByText("Delete User")).toBeInTheDocument();
    expect(screen.queryByText("Get Users")).not.toBeInTheDocument();
  });

  it("shows a no-match message when the search term matches nothing", async () => {
    const user = userEvent.setup();
    activate();
    requestsMock.list.mockResolvedValue([req()]);

    renderPage();
    await screen.findByText("Get Users");

    await user.type(screen.getByPlaceholderText("Search requests…"), "nonexistent");

    expect(await screen.findByText(/No requests match/)).toBeInTheDocument();
  });

  it("changes request-level TLS verification override and autosaves", async () => {
    const user = userEvent.setup();
    activate();
    requestsMock.list.mockResolvedValue([req()]);
    requestsMock.update.mockResolvedValue(req({ verifyTls: false }));

    renderPage();
    await user.click(await screen.findByText("Get Users"));

    await user.click(screen.getByRole("button", { name: "settings" }));
    const tlsSelect = screen.getByLabelText("TLS verification");
    expect(tlsSelect).toHaveValue("inherit");

    await user.selectOptions(tlsSelect, "allow");

    await waitFor(() =>
      expect(requestsMock.update).toHaveBeenCalledWith(
        "demo",
        "req-1",
        expect.objectContaining({ verifyTls: false })
      )
    );
  });

  it("renders cookies tab empty state before send", async () => {
    const user = userEvent.setup();
    activate();
    requestsMock.list.mockResolvedValue([req()]);

    renderPage();
    await user.click(await screen.findByText("Get Users"));

    await user.click(screen.getByRole("button", { name: "cookies" }));
    expect(screen.getByText("Send the request to see cookie activity here.")).toBeInTheDocument();
  });
});
