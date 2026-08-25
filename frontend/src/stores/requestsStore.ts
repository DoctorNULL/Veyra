import { create } from "zustand";
import { requestsApi } from "../services/requestsApi";
import { categoriesApi } from "../services/categoriesApi";
import type {
  Category,
  CategoryStats,
  CreateCategoryInput,
  HttpMethod,
  RequestDefinition,
  RequestDraft,
  UpdateCategoryInput
} from "../models/request";

interface RequestsState {
  projectSlug: string | null;
  requests: RequestDefinition[];
  categories: Category[];
  categoryStats: Record<string, CategoryStats>;
  loading: boolean;
  error: string | null;
  selectedRequestId: string | null;

  load: (projectSlug: string) => Promise<void>;
  loadCategoryStats: (projectSlug?: string) => Promise<void>;
  selectRequest: (id: string | null) => void;

  createRequest: (name: string, method: HttpMethod, categoryId: string | null) => Promise<RequestDefinition>;
  saveRequest: (id: string, patch: Partial<RequestDraft>) => Promise<void>;
  deleteRequest: (id: string) => Promise<void>;
  duplicateRequest: (id: string) => Promise<RequestDefinition>;

  createCategory: (input: string | CreateCategoryInput) => Promise<Category>;
  updateCategory: (id: string, patch: UpdateCategoryInput) => Promise<Category>;
  renameCategory: (id: string, name: string) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  duplicateCategory: (id: string, input?: { name?: string; includeRequests?: boolean }) => Promise<void>;
  reorderCategories: (categoryIds: string[]) => Promise<void>;
  assignCategoryRequests: (categoryId: string | null, requestIds: string[]) => Promise<void>;
}

export const useRequestsStore = create<RequestsState>((set, get) => ({
  projectSlug: null,
  requests: [],
  categories: [],
  categoryStats: {},
  loading: false,
  error: null,
  selectedRequestId: null,

  load: async (projectSlug) => {
    set({ loading: true, error: null, projectSlug });
    try {
      const statsPromise =
        typeof categoriesApi.getStats === "function"
          ? categoriesApi.getStats(projectSlug).catch(() => ({} as Record<string, CategoryStats>))
          : Promise.resolve({} as Record<string, CategoryStats>);

      const [requests, categories, stats] = await Promise.all([
        requestsApi.list(projectSlug),
        categoriesApi.list(projectSlug),
        statsPromise
      ]);
      const stillSelected = get().selectedRequestId;
      set({
        requests,
        categories,
        categoryStats: stats || {},
        loading: false,
        selectedRequestId: requests.some((r) => r.id === stillSelected) ? stillSelected : null
      });
    } catch (error) {
      set({
        error: error instanceof Error ? error.message : "Could not load requests",
        loading: false
      });
    }
  },

  loadCategoryStats: async (projectSlug) => {
    const slug = projectSlug || get().projectSlug;
    if (!slug || typeof categoriesApi.getStats !== "function") return;
    try {
      const stats = await categoriesApi.getStats(slug);
      set({ categoryStats: stats });
    } catch {
      // stats failure is non-fatal
    }
  },

  selectRequest: (id) => set({ selectedRequestId: id }),

  createRequest: async (name, method, categoryId) => {
    const { projectSlug, requests } = get();
    if (!projectSlug) throw new Error("No active project");
    const created = await requestsApi.create(projectSlug, { name, method, categoryId });
    set({ requests: [...requests, created], selectedRequestId: created.id });
    return created;
  },

  saveRequest: async (id, patch) => {
    const { projectSlug, requests } = get();
    if (!projectSlug) throw new Error("No active project");
    const updated = await requestsApi.update(projectSlug, id, patch);
    set({ requests: requests.map((r) => (r.id === id ? updated : r)) });
  },

  deleteRequest: async (id) => {
    const { projectSlug, requests, selectedRequestId } = get();
    if (!projectSlug) throw new Error("No active project");
    await requestsApi.remove(projectSlug, id);
    set({
      requests: requests.filter((r) => r.id !== id),
      selectedRequestId: selectedRequestId === id ? null : selectedRequestId
    });
  },

  duplicateRequest: async (id) => {
    const { projectSlug, requests } = get();
    if (!projectSlug) throw new Error("No active project");
    const duplicated = await requestsApi.duplicate(projectSlug, id);
    set({ requests: [...requests, duplicated], selectedRequestId: duplicated.id });
    return duplicated;
  },

  createCategory: async (input) => {
    const { projectSlug, categories } = get();
    if (!projectSlug) throw new Error("No active project");
    const created = await categoriesApi.create(projectSlug, input);
    set({ categories: [...categories, created] });
    void get().loadCategoryStats();
    return created;
  },

  updateCategory: async (id, patch) => {
    const { projectSlug, categories } = get();
    if (!projectSlug) throw new Error("No active project");
    const updated = await categoriesApi.update(projectSlug, id, patch);
    set({ categories: categories.map((c) => (c.id === id ? updated : c)) });
    void get().loadCategoryStats();
    return updated;
  },

  renameCategory: async (id, name) => {
    const { projectSlug, categories } = get();
    if (!projectSlug) throw new Error("No active project");
    const renamed = await categoriesApi.rename(projectSlug, id, name);
    set({ categories: categories.map((c) => (c.id === id ? renamed : c)) });
    void get().loadCategoryStats();
  },

  deleteCategory: async (id) => {
    const { projectSlug, categories, requests } = get();
    if (!projectSlug) throw new Error("No active project");
    await categoriesApi.remove(projectSlug, id);
    set({
      categories: categories.filter((c) => c.id !== id),
      requests: requests.map((r) => (r.categoryId === id ? { ...r, categoryId: null } : r))
    });
    void get().loadCategoryStats();
  },

  duplicateCategory: async (id, input = {}) => {
    const { projectSlug } = get();
    if (!projectSlug) throw new Error("No active project");
    await categoriesApi.duplicate(projectSlug, id, input);
    await get().load(projectSlug);
  },

  reorderCategories: async (categoryIds) => {
    const { projectSlug } = get();
    if (!projectSlug) throw new Error("No active project");
    const reordered = await categoriesApi.reorder(projectSlug, categoryIds);
    set({ categories: reordered });
  },

  assignCategoryRequests: async (categoryId, requestIds) => {
    const { projectSlug, requests } = get();
    if (!projectSlug) throw new Error("No active project");
    await categoriesApi.assignRequests(projectSlug, categoryId, requestIds);
    const idSet = new Set(requestIds);
    set({
      requests: requests.map((r) => (idSet.has(r.id) ? { ...r, categoryId } : r))
    });
    void get().loadCategoryStats();
  }
}));

