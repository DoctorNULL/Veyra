import { apiClient } from "./api";
import type { Category, CategoryStats, CreateCategoryInput, RequestDefinition, UpdateCategoryInput } from "../models/request";
import type { TestCase } from "../models/testCase";

const base = (projectSlug: string) => `/api/projects/${encodeURIComponent(projectSlug)}/categories`;

export const categoriesApi = {
  list: (projectSlug: string) => apiClient.get<Category[]>(base(projectSlug)),

  get: (projectSlug: string, categoryId: string) =>
    apiClient.get<Category>(`${base(projectSlug)}/${encodeURIComponent(categoryId)}`),

  create: (projectSlug: string, input: string | CreateCategoryInput) => {
    const payload = typeof input === "string" ? { name: input } : input;
    return apiClient.post<Category>(base(projectSlug), payload);
  },

  update: (projectSlug: string, categoryId: string, input: UpdateCategoryInput) =>
    apiClient.patch<Category>(`${base(projectSlug)}/${encodeURIComponent(categoryId)}`, input),

  rename: (projectSlug: string, categoryId: string, name: string) =>
    apiClient.patch<Category>(`${base(projectSlug)}/${encodeURIComponent(categoryId)}`, { name }),

  duplicate: (projectSlug: string, categoryId: string, input: { name?: string; includeRequests?: boolean } = {}) =>
    apiClient.post<{ category: Category; clonedRequestsCount: number }>(
      `${base(projectSlug)}/${encodeURIComponent(categoryId)}/duplicate`,
      input
    ),

  reorder: (projectSlug: string, categoryIds: string[]) =>
    apiClient.post<Category[]>(`${base(projectSlug)}/reorder`, { categoryIds }),

  assignRequests: (projectSlug: string, categoryId: string | null, requestIds: string[]) =>
    apiClient.post<{ updatedCount: number }>(
      `${base(projectSlug)}/${categoryId ? encodeURIComponent(categoryId) : "null"}/assign-requests`,
      { requestIds }
    ),

  getStats: (projectSlug: string) =>
    apiClient.get<Record<string, CategoryStats>>(`${base(projectSlug)}/stats`),

  exportCategory: (projectSlug: string, categoryId: string) =>
    apiClient.get<{ category: Category; requests: RequestDefinition[]; testCases: TestCase[] }>(
      `${base(projectSlug)}/${encodeURIComponent(categoryId)}/export`
    ),

  remove: (projectSlug: string, categoryId: string) =>
    apiClient.delete<void>(`${base(projectSlug)}/${encodeURIComponent(categoryId)}`)
};

