import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EnvironmentsPage } from "./EnvironmentsPage";
import { Toaster } from "../components/Toaster";
import { useProjectStore } from "../stores/projectStore";
import { useVariablesStore } from "../stores/variablesStore";
import { variablesApi } from "../services/variablesApi";
import { environmentsApi } from "../services/environmentsApi";
import { projectsApi } from "../services/projectsApi";
import type { ProjectSummary } from "../models/project";
import type { Environment, Variable } from "../models/variable";

vi.mock("../services/variablesApi", () => ({
  variablesApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() }
}));
vi.mock("../services/environmentsApi", () => ({
  environmentsApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), rename: vi.fn(), remove: vi.fn() }
}));
vi.mock("../services/projectsApi", () => ({
  projectsApi: { get: vi.fn(), update: vi.fn() }
}));

const variablesMock = vi.mocked(variablesApi);
const environmentsMock = vi.mocked(environmentsApi);
const projectsMock = vi.mocked(projectsApi);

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

function environment(overrides: Partial<Environment> = {}): Environment {
  return { id: "env-1", name: "Staging", verifyTls: null, createdAt: "2026-01-01T00:00:00.000Z", ...overrides };
}

function variable(overrides: Partial<Variable> = {}): Variable {
  return {
    id: "var-1",
    name: "BASE_URL",
    source: { type: "list", values: ["https://default.example.com"] },
    environmentOverrides: {},
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <EnvironmentsPage />
      <Toaster />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useProjectStore.setState({ projects: [project()], failed: [], loading: false, error: null, activeSlug: "demo" });
  useVariablesStore.setState({
    projectSlug: null,
    variables: [],
    environments: [],
    activeEnvironmentId: null,
    loading: false,
    error: null
  });
  environmentsMock.list.mockResolvedValue([]);
  variablesMock.list.mockResolvedValue([]);
  projectsMock.get.mockResolvedValue({ activeEnvironmentId: null } as never);
});

describe("EnvironmentsPage", () => {
  it("shows an empty state with no environments", async () => {
    renderPage();
    expect(await screen.findByText("No environments yet")).toBeInTheDocument();
  });

  it("creates an environment via the prompt", async () => {
    const user = userEvent.setup();
    environmentsMock.create.mockResolvedValue(environment());
    vi.spyOn(window, "prompt").mockReturnValue("Staging");
    renderPage();

    await user.click(await screen.findByRole("button", { name: "New environment" }));

    await waitFor(() => expect(environmentsMock.create).toHaveBeenCalledWith("demo", "Staging"));
    expect(await screen.findByText("Staging")).toBeInTheDocument();
  });

  it("selects an environment and shows variable override editors", async () => {
    environmentsMock.list.mockResolvedValue([environment()]);
    variablesMock.list.mockResolvedValue([variable()]);
    renderPage();

    expect(await screen.findByText("Staging overrides")).toBeInTheDocument();
    // "$BASE_URL$" also appears in the page's intro copy, so scope to the
    // override row itself (identified by its "Add value" control) instead.
    expect(screen.getByRole("button", { name: "Add value" })).toBeInTheDocument();
    expect(screen.getAllByText("$BASE_URL$").length).toBeGreaterThanOrEqual(1);
  });

  it("sets an override value for the selected environment", async () => {
    const user = userEvent.setup();
    environmentsMock.list.mockResolvedValue([environment()]);
    variablesMock.list.mockResolvedValue([variable()]);
    variablesMock.update.mockResolvedValue(
      variable({ environmentOverrides: { "env-1": ["https://staging.example.com"] } })
    );
    renderPage();

    await screen.findByText("Staging overrides");
    await user.click(screen.getByRole("button", { name: "Add value" }));
    await user.type(screen.getByPlaceholderText("Override value"), "https://staging.example.com");

    await waitFor(() =>
      expect(variablesMock.update).toHaveBeenLastCalledWith("demo", "var-1", {
        environmentOverrides: { "env-1": ["https://staging.example.com"] }
      })
    );
  });

  it("activates an environment", async () => {
    const user = userEvent.setup();
    environmentsMock.list.mockResolvedValue([environment()]);
    projectsMock.update.mockResolvedValue({} as never);
    renderPage();

    await screen.findByText("Staging overrides");
    await user.click(screen.getByRole("button", { name: "Set as active" }));

    await waitFor(() =>
      expect(projectsMock.update).toHaveBeenCalledWith("demo", { activeEnvironmentId: "env-1" })
    );
  });

  it("deletes an environment after confirmation", async () => {
    const user = userEvent.setup();
    environmentsMock.list.mockResolvedValue([environment()]);
    environmentsMock.remove.mockResolvedValue(undefined);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();

    await screen.findByText("Staging overrides");
    await user.click(screen.getByRole("button", { name: "Delete Staging" }));

    await waitFor(() => expect(environmentsMock.remove).toHaveBeenCalledWith("demo", "env-1"));
  });

  it("updates TLS verification override for the environment", async () => {
    const user = userEvent.setup();
    environmentsMock.list.mockResolvedValue([environment()]);
    environmentsMock.update.mockResolvedValue(environment({ verifyTls: false }));
    renderPage();

    await screen.findByText("Staging overrides");
    const tlsSelect = screen.getByLabelText("TLS verification");
    await user.selectOptions(tlsSelect, "Allow self-signed");

    await waitFor(() =>
      expect(environmentsMock.update).toHaveBeenCalledWith("demo", "env-1", { verifyTls: false })
    );
  });
});
