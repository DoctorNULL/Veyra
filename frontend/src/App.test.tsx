import { render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: "ok", version: "0.1.0", uptimeSeconds: 1 })
    })
  );
});

describe("App", () => {
  it("renders the Veyra shell with full navigation", async () => {
    render(
      <MemoryRouter initialEntries={["/projects"]}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getByText("Veyra")).toBeInTheDocument();
    const nav = within(screen.getByRole("navigation"));
    for (const label of [
      "Projects",
      "Requests",
      "Variables",
      "Test Runner",
      "Stress Testing",
      "Reports",
      "Settings",
      "Help"
    ]) {
      expect(nav.getByText(label)).toBeInTheDocument();
    }

    await waitFor(() => expect(screen.getByText(/Backend connected/)).toBeInTheDocument());
  });

  it("redirects the index route to /projects", async () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <App />
      </MemoryRouter>
    );

    expect(screen.getAllByText("Projects").length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getByText(/Backend connected/)).toBeInTheDocument());
  });
});
