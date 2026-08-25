import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRequestsStore } from "./requestsStore";
import { requestsApi } from "../services/requestsApi";
import { categoriesApi } from "../services/categoriesApi";
import type { Category, RequestDefinition } from "../models/request";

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
  categoriesApi: {
    list: vi.fn(),
    create: vi.fn(),
    rename: vi.fn(),
    remove: vi.fn()
  }
}));

const requestsMock = vi.mocked(requestsApi);
const categoriesMock = vi.mocked(categoriesApi);

function request(overrides: Partial<RequestDefinition> = {}): RequestDefinition {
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

function category(overrides: Partial<Category> = {}): Category {
  return { id: "cat-1", name: "Users", createdAt: "2026-01-01T00:00:00.000Z", ...overrides };
}

beforeEach(() => {
  vi.clearAllMocks();
  useRequestsStore.setState({
    projectSlug: null,
    requests: [],
    categories: [],
    loading: false,
    error: null,
    selectedRequestId: null
  });
});

describe("load", () => {
  it("loads requests and categories for the project", async () => {
    requestsMock.list.mockResolvedValue([request()]);
    categoriesMock.list.mockResolvedValue([category()]);

    await useRequestsStore.getState().load("demo");

    const state = useRequestsStore.getState();
    expect(state.requests).toHaveLength(1);
    expect(state.categories).toHaveLength(1);
    expect(state.loading).toBe(false);
    expect(requestsMock.list).toHaveBeenCalledWith("demo");
  });

  it("clears the selection when the previously selected request no longer exists", async () => {
    requestsMock.list.mockResolvedValue([]);
    categoriesMock.list.mockResolvedValue([]);
    useRequestsStore.setState({ selectedRequestId: "gone" });

    await useRequestsStore.getState().load("demo");

    expect(useRequestsStore.getState().selectedRequestId).toBeNull();
  });

  it("keeps the selection when the request is still present", async () => {
    requestsMock.list.mockResolvedValue([request({ id: "keep-me" })]);
    categoriesMock.list.mockResolvedValue([]);
    useRequestsStore.setState({ selectedRequestId: "keep-me" });

    await useRequestsStore.getState().load("demo");

    expect(useRequestsStore.getState().selectedRequestId).toBe("keep-me");
  });

  it("surfaces a load failure without throwing", async () => {
    requestsMock.list.mockRejectedValue(new Error("network down"));
    categoriesMock.list.mockResolvedValue([]);

    await useRequestsStore.getState().load("demo");

    expect(useRequestsStore.getState().error).toBe("network down");
  });
});

describe("createRequest", () => {
  it("appends the created request and selects it", async () => {
    useRequestsStore.setState({ projectSlug: "demo" });
    requestsMock.create.mockResolvedValue(request({ id: "new-id" }));

    const created = await useRequestsStore.getState().createRequest("Get Users", "GET", null);

    expect(created.id).toBe("new-id");
    expect(useRequestsStore.getState().requests).toHaveLength(1);
    expect(useRequestsStore.getState().selectedRequestId).toBe("new-id");
  });

  it("throws when there is no active project", async () => {
    await expect(useRequestsStore.getState().createRequest("x", "GET", null)).rejects.toThrow(
      "No active project"
    );
  });
});

describe("saveRequest", () => {
  it("replaces the request in place with the server's response", async () => {
    useRequestsStore.setState({ projectSlug: "demo", requests: [request()] });
    requestsMock.update.mockResolvedValue(request({ name: "Renamed" }));

    await useRequestsStore.getState().saveRequest("req-1", { name: "Renamed" });

    expect(useRequestsStore.getState().requests[0].name).toBe("Renamed");
  });
});

describe("deleteRequest", () => {
  it("removes the request and clears selection if it was selected", async () => {
    useRequestsStore.setState({
      projectSlug: "demo",
      requests: [request()],
      selectedRequestId: "req-1"
    });
    requestsMock.remove.mockResolvedValue(undefined);

    await useRequestsStore.getState().deleteRequest("req-1");

    expect(useRequestsStore.getState().requests).toEqual([]);
    expect(useRequestsStore.getState().selectedRequestId).toBeNull();
  });
});

describe("duplicateRequest", () => {
  it("appends the copy and selects it", async () => {
    useRequestsStore.setState({ projectSlug: "demo", requests: [request()] });
    requestsMock.duplicate.mockResolvedValue(request({ id: "copy-id", name: "Get Users (copy)" }));

    const copy = await useRequestsStore.getState().duplicateRequest("req-1");

    expect(copy.id).toBe("copy-id");
    expect(useRequestsStore.getState().requests).toHaveLength(2);
    expect(useRequestsStore.getState().selectedRequestId).toBe("copy-id");
  });
});

describe("categories", () => {
  it("creates a category", async () => {
    useRequestsStore.setState({ projectSlug: "demo" });
    categoriesMock.create.mockResolvedValue(category());

    await useRequestsStore.getState().createCategory("Users");

    expect(useRequestsStore.getState().categories).toHaveLength(1);
  });

  it("un-categorizes requests locally when their category is deleted", async () => {
    useRequestsStore.setState({
      projectSlug: "demo",
      categories: [category()],
      requests: [request({ categoryId: "cat-1" })]
    });
    categoriesMock.remove.mockResolvedValue(undefined);

    await useRequestsStore.getState().deleteCategory("cat-1");

    expect(useRequestsStore.getState().categories).toEqual([]);
    expect(useRequestsStore.getState().requests[0].categoryId).toBeNull();
  });
});
