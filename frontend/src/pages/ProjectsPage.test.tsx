import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProjectsPage } from "./ProjectsPage";
import { Toaster } from "../components/Toaster";
import { projectsApi } from "../services/projectsApi";
import { useProjectStore } from "../stores/projectStore";
import type { Project, ProjectSummary } from "../models/project";

vi.mock("../services/projectsApi", () => ({
  projectsApi: {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    duplicate: vi.fn(),
    export: vi.fn(),
    import: vi.fn()
  }
}));

const mocked = vi.mocked(projectsApi);

function summary(overrides: Partial<ProjectSummary> = {}): ProjectSummary {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    slug: "orders-api",
    name: "Orders API",
    description: "Order endpoints",
    createdAt: "2026-08-01T10:00:00.000Z",
    updatedAt: "2026-08-02T10:00:00.000Z",
    counts: { requests: 3, variables: 2, environments: 1, testCases: 0, stressConfigurations: 0 },
    ...overrides
  };
}

/** Mirrors how AppShell composes the page, so toasts have somewhere to render. */
function renderPage() {
  return render(
    <MemoryRouter>
      <ProjectsPage />
      <Toaster />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  useProjectStore.setState({ projects: [], failed: [], loading: false, error: null, activeSlug: null });
  mocked.list.mockResolvedValue({ projects: [], failed: [] });
});

describe("ProjectsPage", () => {
  it("shows an empty state when there are no projects", async () => {
    renderPage();

    expect(await screen.findByText("No projects yet")).toBeInTheDocument();
  });

  it("renders a card per project with its counts", async () => {
    mocked.list.mockResolvedValue({ projects: [summary()], failed: [] });
    renderPage();

    const card = await screen.findByRole("article");
    expect(within(card).getByText("Orders API")).toBeInTheDocument();
    expect(within(card).getByText("Order endpoints")).toBeInTheDocument();
    expect(within(card).getByText("3")).toBeInTheDocument();
  });

  it("creates a project and marks it active", async () => {
    const user = userEvent.setup();
    mocked.create.mockResolvedValue({ slug: "new-api", name: "New API" } as Project);
    // The refresh that follows creation sees the new project, as it would live.
    mocked.list
      .mockResolvedValueOnce({ projects: [], failed: [] })
      .mockResolvedValue({ projects: [summary({ slug: "new-api", name: "New API" })], failed: [] });
    renderPage();

    await user.click(await screen.findByRole("button", { name: "New project" }));
    await user.type(screen.getByLabelText("Name"), "New API");
    await user.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => expect(mocked.create).toHaveBeenCalledWith({ name: "New API", description: undefined }));
    expect(useProjectStore.getState().activeSlug).toBe("new-api");
    expect(await screen.findByText(/Created "New API"/)).toBeInTheDocument();
  });

  it("does not allow creating a project without a name", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "New project" }));

    expect(screen.getByRole("button", { name: "Create" })).toBeDisabled();
    expect(mocked.create).not.toHaveBeenCalled();
  });

  it("renames a project", async () => {
    const user = userEvent.setup();
    mocked.list.mockResolvedValue({ projects: [summary()], failed: [] });
    mocked.update.mockResolvedValue({} as Project);
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Rename" }));
    const nameInput = screen.getByLabelText("Name");
    await user.clear(nameInput);
    await user.type(nameInput, "Billing API");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(mocked.update).toHaveBeenCalledWith("orders-api", {
        name: "Billing API",
        description: "Order endpoints"
      })
    );
  });

  it("confirms before deleting and clears the active project", async () => {
    const user = userEvent.setup();
    mocked.list.mockResolvedValue({ projects: [summary()], failed: [] });
    mocked.remove.mockResolvedValue(undefined);
    useProjectStore.setState({ activeSlug: "orders-api" });
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Delete" }));
    // Nothing is deleted until the dialog is confirmed.
    expect(mocked.remove).not.toHaveBeenCalled();

    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(mocked.remove).toHaveBeenCalledWith("orders-api"));
    expect(useProjectStore.getState().activeSlug).toBeNull();
  });

  it("duplicates a project", async () => {
    const user = userEvent.setup();
    mocked.list.mockResolvedValue({ projects: [summary()], failed: [] });
    mocked.duplicate.mockResolvedValue({ name: "Orders API (copy)" } as Project);
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Duplicate" }));

    await waitFor(() => expect(mocked.duplicate).toHaveBeenCalledWith("orders-api"));
    expect(await screen.findByText(/Duplicated as "Orders API \(copy\)"/)).toBeInTheDocument();
  });

  it("exports without secrets by default and warns before including them", async () => {
    const user = userEvent.setup();
    mocked.list.mockResolvedValue({ projects: [summary()], failed: [] });
    mocked.export.mockResolvedValue({ veyraExportVersion: 1 } as never);
    URL.createObjectURL = vi.fn(() => "blob:mock");
    URL.revokeObjectURL = vi.fn();
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Export" }));
    expect(screen.getByText("Including secrets is risky")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Export without secrets" }));

    await waitFor(() => expect(mocked.export).toHaveBeenCalledWith("orders-api", false));
  });

  it("surfaces a backend failure as an error toast", async () => {
    const user = userEvent.setup();
    mocked.create.mockRejectedValue(new Error("Project name is required"));
    renderPage();

    await user.click(await screen.findByRole("button", { name: "New project" }));
    await user.type(screen.getByLabelText("Name"), "x");
    await user.click(screen.getByRole("button", { name: "Create" }));

    expect(await screen.findByText("Project name is required")).toBeInTheDocument();
  });

  it("reports project folders that could not be loaded", async () => {
    mocked.list.mockResolvedValue({
      projects: [],
      failed: [{ slug: "broken", reason: "corrupted project.json" }]
    });
    renderPage();

    expect(await screen.findByText(/could not be loaded/i)).toBeInTheDocument();
    expect(screen.getByText(/corrupted project.json/)).toBeInTheDocument();
  });

  it("opens a project and remembers the selection", async () => {
    const user = userEvent.setup();
    mocked.list.mockResolvedValue({ projects: [summary()], failed: [] });
    renderPage();

    await user.click(await screen.findByRole("button", { name: "Open" }));

    expect(useProjectStore.getState().activeSlug).toBe("orders-api");
    expect(localStorage.getItem("veyra.activeProjectSlug")).toBe("orders-api");
  });
});
