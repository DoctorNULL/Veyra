import { apiClient } from "./api";
import type { ExecuteResult, RequestDraft } from "../models/request";

export const executeApi = {
  execute: (projectSlug: string, draft: RequestDraft) =>
    apiClient.post<ExecuteResult>(`/api/projects/${encodeURIComponent(projectSlug)}/execute`, draft)
};
