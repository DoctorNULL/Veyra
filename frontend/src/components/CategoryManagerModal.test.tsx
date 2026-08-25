import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CategoryManagerModal } from "./CategoryManagerModal";
import { useRequestsStore } from "../stores/requestsStore";
import { useProjectStore } from "../stores/projectStore";
import type { Category, RequestDefinition } from "../models/request";

const mockCategories: Category[] = [
  {
    id: "cat-1",
    name: "Authentication",
    description: "Auth endpoints",
    parentId: null,
    order: 0,
    createdAt: "2026-01-01T00:00:00.000Z"
  },
  {
    id: "cat-2",
    name: "Users",
    description: "User profile management",
    parentId: null,
    order: 1,
    createdAt: "2026-01-01T00:00:00.000Z"
  }
];

const mockRequests: RequestDefinition[] = [
  {
    id: "req-1",
    categoryId: "cat-1",
    name: "Login User",
    description: "",
    method: "POST",
    baseUrl: "https://api.example.com",
    route: "/auth/login",
    headers: [],
    queryParams: [],
    pathParams: [],
    body: { mode: "none" },
    validResponseExample: null,
    extractionRules: [],
    expectedResponseTimeMs: 200,
    computationalPower: "low",
    destructiveness: "safe",
    verifyTls: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z"
  },
  {
    id: "req-2",
    categoryId: null,
    name: "Unassigned Endpoint",
    description: "",
    method: "GET",
    baseUrl: "https://api.example.com",
    route: "/health",
    headers: [],
    queryParams: [],
    pathParams: [],
    body: { mode: "none" },
    validResponseExample: null,
    extractionRules: [],
    expectedResponseTimeMs: 200,
    computationalPower: "low",
    destructiveness: "safe",
    verifyTls: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z"
  }
];

describe("CategoryManagerModal", () => {
  beforeEach(() => {
    useProjectStore.setState({ activeSlug: "demo-project" });
    useRequestsStore.setState({
      categories: mockCategories,
      requests: mockRequests,
      categoryStats: {
        "cat-1": {
          categoryId: "cat-1",
          requestCount: 1,
          testCount: 2,
          lastExecution: "2026-01-01T00:00:00.000Z",
          successRate: 100,
          avgResponseTimeMs: 120
        }
      }
    });
  });

  it("renders categories tree, unassigned section, and footer stats", () => {
    render(<CategoryManagerModal open={true} onClose={vi.fn()} />);

    expect(screen.getByText("📁 Category & Hierarchy Manager")).toBeInTheDocument();
    expect(screen.getByText("Authentication")).toBeInTheDocument();
    expect(screen.getByText("Users")).toBeInTheDocument();
    expect(screen.getByText("Unassigned Requests")).toBeInTheDocument();
    expect(screen.getByText(/2 Categories/)).toBeInTheDocument();
    expect(screen.getByText(/1 Unassigned/)).toBeInTheDocument();
  });

  it("selecting a category displays assigned requests, metrics, and sub-tabs", async () => {
    render(<CategoryManagerModal open={true} onClose={vi.fn()} />);

    const authCategoryNode = screen.getByText("Authentication");
    fireEvent.click(authCategoryNode);

    await waitFor(() => {
      expect(screen.getByText("Login User")).toBeInTheDocument();
      expect(screen.getAllByText("100%").length).toBeGreaterThan(0);
      expect(screen.getByText("120 ms")).toBeInTheDocument();
      expect(screen.getByText("Add Requests to Category")).toBeInTheDocument();
      expect(screen.getByText("Category Settings")).toBeInTheDocument();
    });
  });

  it("switches to Add Requests tab and shows unassigned candidate requests", async () => {
    render(<CategoryManagerModal open={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByText("Authentication"));
    fireEvent.click(screen.getByText("Add Requests to Category"));

    await waitFor(() => {
      expect(screen.getByText("Unassigned Endpoint")).toBeInTheDocument();
      expect(screen.getByText("Unassigned")).toBeInTheDocument();
      expect(screen.getByText(/Add Selected to "Authentication"/)).toBeInTheDocument();
    });
  });

  it("selecting Unassigned Requests displays all orphan requests with bulk assignment controls", async () => {
    render(<CategoryManagerModal open={true} onClose={vi.fn()} />);

    fireEvent.click(screen.getByText("Unassigned Requests"));

    await waitFor(() => {
      expect(
        screen.getByText(
          "These requests do not belong to any category. Select requests below to organize them into a category."
        )
      ).toBeInTheDocument();
      expect(screen.getByText("Unassigned Endpoint")).toBeInTheDocument();
      expect(screen.getByText("Choose Category...")).toBeInTheDocument();
    });
  });

  it("opens create category form when clicking new category button", async () => {
    render(<CategoryManagerModal open={true} onClose={vi.fn()} />);

    const newCatButton = screen.getByTitle("Create a new root category");
    fireEvent.click(newCatButton);

    expect(screen.getByPlaceholderText(/Category Name/i)).toBeInTheDocument();
    expect(screen.getByText("Create Root Category")).toBeInTheDocument();
  });
});
