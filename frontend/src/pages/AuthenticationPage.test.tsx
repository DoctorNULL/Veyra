import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthenticationPage } from "./AuthenticationPage";
import { Toaster } from "../components/Toaster";
import { useProjectStore } from "../stores/projectStore";
import { useAuthenticationStore } from "../stores/authenticationStore";
import { useRequestsStore } from "../stores/requestsStore";
import { authenticationApi } from "../services/authenticationApi";
import { cookiesApi } from "../services/cookiesApi";
import { requestsApi } from "../services/requestsApi";
import { categoriesApi } from "../services/categoriesApi";
import type { ProjectSummary } from "../models/project";
import type { AuthenticationConfig, Cookie } from "../models/authentication";
import type { RequestDefinition } from "../models/request";

vi.mock("../services/authenticationApi", () => ({
  authenticationApi: { get: vi.fn(), set: vi.fn(), clear: vi.fn() }
}));
vi.mock("../services/cookiesApi", () => ({
  cookiesApi: {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    clearByDomain: vi.fn(),
    clear: vi.fn()
  }
}));
vi.mock("../services/requestsApi", () => ({
  requestsApi: { list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), duplicate: vi.fn() }
}));
vi.mock("../services/categoriesApi", () => ({
  categoriesApi: { list: vi.fn(), create: vi.fn(), rename: vi.fn(), remove: vi.fn() }
}));

const authMock = vi.mocked(authenticationApi);
const cookiesMock = vi.mocked(cookiesApi);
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
    counts: { requests: 0, variables: 0, environments: 0, testCases: 0, stressConfigurations: 0 }
  };
}

function loginRequest(overrides: Partial<RequestDefinition> = {}): RequestDefinition {
  return {
    id: "req-1",
    categoryId: null,
    name: "Login",
    description: "",
    method: "POST",
    baseUrl: "https://api.example.com",
    route: "/login",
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

function cookie(overrides: Partial<Cookie> = {}): Cookie {
  return {
    id: "cookie-1",
    name: "session",
    value: "abc",
    domain: "example.com",
    path: "/",
    expiresAt: null,
    secure: false,
    httpOnly: false,
    sameSite: null,
    priority: null,
    hostOnly: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AuthenticationPage />
      <Toaster />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useProjectStore.setState({ projects: [project()], failed: [], loading: false, error: null, activeSlug: "demo" });
  useAuthenticationStore.setState({ projectSlug: null, config: null, cookies: [], loading: false, error: null });
  useRequestsStore.setState({
    projectSlug: null,
    requests: [],
    categories: [],
    loading: false,
    error: null,
    selectedRequestId: null
  });
  authMock.get.mockResolvedValue(null);
  cookiesMock.list.mockResolvedValue([]);
  requestsMock.list.mockResolvedValue([]);
  categoriesMock.list.mockResolvedValue([]);
});

describe("AuthenticationPage", () => {
  it("shows an empty-project state with no active project", () => {
    useProjectStore.setState({ activeSlug: null });
    renderPage();
    expect(screen.getByText("No project open")).toBeInTheDocument();
  });

  it("prompts to create a request first when none exist", async () => {
    renderPage();
    expect(await screen.findByText(/No requests yet/)).toBeInTheDocument();
  });

  it("lists existing requests as login/refresh/fallback options and saves a selection", async () => {
    const user = userEvent.setup();
    requestsMock.list.mockResolvedValue([loginRequest()]);
    authMock.set.mockResolvedValue({
      enabled: true,
      loginRequestId: "req-1",
      refreshRequestId: null,
      fallbackLoginRequestId: null,
      tokenVariableName: "ACCESS_TOKEN",
      injectionLocation: "header",
      injectionName: "Authorization",
      injectionValueTemplate: "Bearer $ACCESS_TOKEN$",
      refreshOn401: true,
      reauthTriggerKeyword: "Expired"
    } satisfies AuthenticationConfig);
    renderPage();

    await screen.findAllByText("Login");
    await user.selectOptions(screen.getByLabelText("Login request"), "req-1");

    await waitFor(() =>
      expect(authMock.set).toHaveBeenCalledWith("demo", expect.objectContaining({ loginRequestId: "req-1" }))
    );
  });

  it("toggles enabled and autosaves", async () => {
    const user = userEvent.setup();
    authMock.set.mockResolvedValue({
      enabled: true,
      loginRequestId: null,
      refreshRequestId: null,
      fallbackLoginRequestId: null,
      tokenVariableName: "ACCESS_TOKEN",
      injectionLocation: "header",
      injectionName: "Authorization",
      injectionValueTemplate: "Bearer $ACCESS_TOKEN$",
      refreshOn401: true,
      reauthTriggerKeyword: "Expired"
    } satisfies AuthenticationConfig);
    renderPage();

    await user.click(await screen.findByLabelText("Enable authentication"));

    await waitFor(() => expect(authMock.set).toHaveBeenCalledWith("demo", expect.objectContaining({ enabled: true })));
  });

  it("switches the injection location to a query parameter and saves it", async () => {
    const user = userEvent.setup();
    authMock.set.mockResolvedValue({
      enabled: false,
      loginRequestId: null,
      refreshRequestId: null,
      fallbackLoginRequestId: null,
      tokenVariableName: "ACCESS_TOKEN",
      injectionLocation: "queryParam",
      injectionName: "access_token",
      injectionValueTemplate: "$ACCESS_TOKEN$",
      refreshOn401: true,
      reauthTriggerKeyword: "Expired"
    } satisfies AuthenticationConfig);
    renderPage();

    await user.selectOptions(await screen.findByLabelText("Inject via"), "Query parameter");
    await user.clear(screen.getByLabelText("Query parameter name"));
    await user.type(screen.getByLabelText("Query parameter name"), "access_token");

    await waitFor(() =>
      expect(authMock.set).toHaveBeenLastCalledWith(
        "demo",
        expect.objectContaining({ injectionLocation: "queryParam", injectionName: "access_token" })
      )
    );
  });

  it("shows captured cookies and deletes one", async () => {
    const user = userEvent.setup();
    cookiesMock.list.mockResolvedValue([cookie()]);
    cookiesMock.remove.mockResolvedValue(undefined);
    renderPage();

    expect(await screen.findByText("session")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove session" }));

    await waitFor(() => expect(cookiesMock.remove).toHaveBeenCalledWith("demo", "cookie-1"));
  });

  it("clears every cookie after confirmation", async () => {
    const user = userEvent.setup();
    cookiesMock.list.mockResolvedValue([cookie()]);
    cookiesMock.clear.mockResolvedValue(undefined);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();

    await screen.findByText("session");
    await user.click(screen.getByRole("button", { name: "Clear all" }));

    await waitFor(() => expect(cookiesMock.clear).toHaveBeenCalledWith("demo"));
  });

  it("clears cookies for a single domain", async () => {
    const user = userEvent.setup();
    cookiesMock.list.mockResolvedValue([
      cookie({ id: "c1", name: "session", domain: "api.example.com" }),
      cookie({ id: "c2", name: "token", domain: "auth.example.com" })
    ]);
    cookiesMock.clearByDomain.mockResolvedValue(undefined);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();

    await screen.findByText("api.example.com");
    const clearDomainButtons = screen.getAllByRole("button", { name: "Clear domain" });
    await user.click(clearDomainButtons[0]);

    await waitFor(() => expect(cookiesMock.clearByDomain).toHaveBeenCalledWith("demo", "api.example.com"));
  });

  it("manually adds a cookie via the form", async () => {
    const user = userEvent.setup();
    cookiesMock.list.mockResolvedValue([]);
    cookiesMock.create.mockResolvedValue(
      cookie({ id: "c-new", name: "custom_cookie", value: "secret123", domain: "test.com", path: "/" })
    );
    renderPage();

    await user.click(await screen.findByRole("button", { name: "+ Add cookie manually" }));
    await user.type(screen.getByLabelText(/Name \*/), "custom_cookie");
    await user.type(screen.getByLabelText("Value"), "secret123");
    await user.type(screen.getByLabelText(/Domain \*/), "test.com");

    await user.click(screen.getByRole("button", { name: "Add" }));

    await waitFor(() =>
      expect(cookiesMock.create).toHaveBeenCalledWith(
        "demo",
        expect.objectContaining({
          name: "custom_cookie",
          value: "secret123",
          domain: "test.com"
        })
      )
    );
  });
});
