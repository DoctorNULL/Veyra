import { apiClient } from "./api";
import type { TestCase, TestCaseDraft } from "../models/testCase";

const base = (projectSlug: string) => `/api/projects/${encodeURIComponent(projectSlug)}/test-cases`;

export const testCasesApi = {
  list: (projectSlug: string, requestId?: string) =>
    apiClient.get<TestCase[]>(
      requestId ? `${base(projectSlug)}?requestId=${encodeURIComponent(requestId)}` : base(projectSlug)
    ),

  create: (projectSlug: string, input: TestCaseDraft) => apiClient.post<TestCase>(base(projectSlug), input),

  generate: (projectSlug: string, requestId: string) =>
    apiClient.post<TestCase[]>(`${base(projectSlug)}/generate`, { requestId }),

  update: (projectSlug: string, testCaseId: string, input: Partial<TestCaseDraft>) =>
    apiClient.patch<TestCase>(`${base(projectSlug)}/${testCaseId}`, input),

  remove: (projectSlug: string, testCaseId: string) =>
    apiClient.delete<void>(`${base(projectSlug)}/${testCaseId}`),

  clear: (projectSlug: string, filter?: { requestId?: string; categoryId?: string }) => {
    const params = new URLSearchParams();
    if (filter?.requestId) params.set("requestId", filter.requestId);
    if (filter?.categoryId) params.set("categoryId", filter.categoryId);
    const qs = params.toString();
    return apiClient.delete<{ deletedCount: number }>(qs ? `${base(projectSlug)}?${qs}` : base(projectSlug));
  }
};

