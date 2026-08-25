import { apiClient } from "./api";
import type { StressConfig, StressConfigDraft } from "../models/stressTest";

const base = (projectSlug: string) => `/api/projects/${encodeURIComponent(projectSlug)}/stress-configs`;

export const stressConfigsApi = {
  list: (projectSlug: string, requestId?: string) =>
    apiClient.get<StressConfig[]>(
      requestId ? `${base(projectSlug)}?requestId=${encodeURIComponent(requestId)}` : base(projectSlug)
    ),

  create: (projectSlug: string, input: StressConfigDraft) => apiClient.post<StressConfig>(base(projectSlug), input),

  update: (projectSlug: string, stressConfigId: string, input: Partial<StressConfigDraft>) =>
    apiClient.patch<StressConfig>(`${base(projectSlug)}/${stressConfigId}`, input),

  remove: (projectSlug: string, stressConfigId: string) =>
    apiClient.delete<void>(`${base(projectSlug)}/${stressConfigId}`)
};
