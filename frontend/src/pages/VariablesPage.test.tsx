import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { VariablesPage } from "./VariablesPage";
import { Toaster } from "../components/Toaster";
import { useProjectStore } from "../stores/projectStore";
import { useVariablesStore } from "../stores/variablesStore";
import { variablesApi } from "../services/variablesApi";
import { environmentsApi } from "../services/environmentsApi";
import { projectsApi } from "../services/projectsApi";
import type { ProjectSummary } from "../models/project";
import type { Variable } from "../models/variable";

vi.mock("../services/variablesApi", () => ({
  variablesApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() }
}));
vi.mock("../services/environmentsApi", () => ({
  environmentsApi: { list: vi.fn(), create: vi.fn(), rename: vi.fn(), remove: vi.fn() }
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

function variable(overrides: Partial<Variable> = {}): Variable {
  return {
    id: "var-1",
    name: "USERNAME",
    source: { type: "list", values: ["alex", "sam"] },
    environmentOverrides: {},
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <VariablesPage />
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

describe("VariablesPage", () => {
  it("shows an empty state with no variables", async () => {
    renderPage();
    expect(await screen.findByText("No variables yet")).toBeInTheDocument();
  });

  it("lists existing variables with their values", async () => {
    variablesMock.list.mockResolvedValue([variable()]);
    renderPage();

    expect(await screen.findByDisplayValue("USERNAME")).toBeInTheDocument();
    expect(screen.getByDisplayValue("alex")).toBeInTheDocument();
    expect(screen.getByDisplayValue("sam")).toBeInTheDocument();
  });

  it("creates a new variable", async () => {
    const user = userEvent.setup();
    variablesMock.create.mockResolvedValue(variable({ id: "new-id", name: "NEW_VAR", source: { type: "list", values: [] } }));
    renderPage();

    await user.click(await screen.findByRole("button", { name: "New variable" }));
    await user.type(screen.getByLabelText("Name"), "NEW_VAR");
    await user.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() =>
      expect(variablesMock.create).toHaveBeenCalledWith("demo", {
        name: "NEW_VAR",
        source: { type: "list", values: [] },
        environmentOverrides: {}
      })
    );
  });

  it("switches a variable to random and shows generator config", async () => {
    const user = userEvent.setup();
    variablesMock.list.mockResolvedValue([variable()]);
    variablesMock.update.mockResolvedValue(
      variable({ source: { type: "random", generator: "uuid", config: {} } })
    );
    renderPage();

    await screen.findByDisplayValue("USERNAME");
    await user.click(screen.getByRole("button", { name: "Random" }));

    await waitFor(() => expect(variablesMock.update).toHaveBeenCalled());
    expect(screen.getByText("No configuration needed.")).toBeInTheDocument();
  });

  it("deletes a variable after confirmation", async () => {
    const user = userEvent.setup();
    variablesMock.list.mockResolvedValue([variable()]);
    variablesMock.remove.mockResolvedValue(undefined);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPage();

    await screen.findByDisplayValue("USERNAME");
    await user.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(variablesMock.remove).toHaveBeenCalledWith("demo", "var-1"));
  });
});
