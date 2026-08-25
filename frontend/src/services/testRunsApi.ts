import { apiClient } from "./api";
import type { TestRunDetail, TestRunSummary } from "../models/testRun";

const base = (projectSlug: string) => `/api/projects/${encodeURIComponent(projectSlug)}/test-runs`;

export const testRunsApi = {
  run: (projectSlug: string, testCaseIds: string[]) =>
    apiClient.post<TestRunDetail>(base(projectSlug), { testCaseIds }),

  listHistory: (projectSlug: string) => apiClient.get<TestRunSummary[]>(base(projectSlug)),

  get: (projectSlug: string, runId: string) => apiClient.get<TestRunDetail>(`${base(projectSlug)}/${runId}`)
};
