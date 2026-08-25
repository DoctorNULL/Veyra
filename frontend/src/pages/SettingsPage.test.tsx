import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsPage } from "./SettingsPage";
import { Toaster } from "../components/Toaster";
import { useProjectStore } from "../stores/projectStore";
import { useSettingsStore } from "../stores/settingsStore";
import { projectsApi } from "../services/projectsApi";
import type { Project, ProjectSettings, ProjectSummary } from "../models/project";

vi.mock("../services/projectsApi", () => ({
  projectsApi: { get: vi.fn(), update: vi.fn() }
}));

const projectsMock = vi.mocked(projectsApi);

function projectSummary(): ProjectSummary {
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

function settings(overrides: Partial<ProjectSettings> = {}): ProjectSettings {
  return {
    defaultExpectedResponseTimeMs: 1000,
    requestTimeoutMs: 30_000,
    followRedirects: true,
    verifyTls: true,
    defaultHeaders: [],
    defaultExportFormat: "html",
    ...overrides
  };
}

function fullProject(overrides: Partial<ProjectSettings> = {}): Project {
  return {
    ...projectSummary(),
    schemaVersion: 1,
    settings: settings(overrides),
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

function renderPage() {
  return render(
    <MemoryRouter>
      <SettingsPage />
      <Toaster />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  useProjectStore.setState({ projects: [projectSummary()], failed: [], loading: false, error: null, activeSlug: "demo" });
  useSettingsStore.setState({ projectSlug: null, settings: null, loading: false, error: null });
  projectsMock.get.mockResolvedValue(fullProject());
});

describe("SettingsPage", () => {
  it("shows an empty-project state with no active project", () => {
    useProjectStore.setState({ activeSlug: null });
    renderPage();
    expect(screen.getByText("No project open")).toBeInTheDocument();
  });

  it("loads and displays the project's settings", async () => {
    projectsMock.get.mockResolvedValue(fullProject({ requestTimeoutMs: 15_000, verifyTls: false }));
    renderPage();

    expect(await screen.findByDisplayValue("15000")).toBeInTheDocument();
    expect(screen.getByLabelText("Verify TLS certificates")).not.toBeChecked();
  });

  it("autosaves a toggled checkbox", async () => {
    const user = userEvent.setup();
    projectsMock.update.mockResolvedValue(fullProject({ followRedirects: false }));
    renderPage();

    await user.click(await screen.findByLabelText("Follow redirects"));

    await waitFor(() =>
      expect(projectsMock.update).toHaveBeenCalledWith("demo", { settings: { followRedirects: false } })
    );
  });

  it("changes the default export format", async () => {
    const user = userEvent.setup();
    projectsMock.update.mockResolvedValue(fullProject({ defaultExportFormat: "csv" }));
    renderPage();

    await user.selectOptions(await screen.findByLabelText("Default export format"), "CSV");

    await waitFor(() =>
      expect(projectsMock.update).toHaveBeenCalledWith("demo", { settings: { defaultExportFormat: "csv" } })
    );
  });
});
