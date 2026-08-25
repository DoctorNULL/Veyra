import { apiClient } from "./api";
import type { RequestDefinition, RequestDraft } from "../models/request";

const base = (projectSlug: string) => `/api/projects/${encodeURIComponent(projectSlug)}/requests`;

export const requestsApi = {
  list: (projectSlug: string) => apiClient.get<RequestDefinition[]>(base(projectSlug)),

  get: (projectSlug: string, requestId: string) =>
    apiClient.get<RequestDefinition>(`${base(projectSlug)}/${requestId}`),

  create: (projectSlug: string, input: Partial<RequestDraft> & { name: string; method: string }) =>
    apiClient.post<RequestDefinition>(base(projectSlug), input),

  update: (projectSlug: string, requestId: string, input: Partial<RequestDraft>) =>
    apiClient.patch<RequestDefinition>(`${base(projectSlug)}/${requestId}`, input),

  remove: (projectSlug: string, requestId: string) =>
    apiClient.delete<void>(`${base(projectSlug)}/${requestId}`),

  duplicate: (projectSlug: string, requestId: string) =>
    apiClient.post<RequestDefinition>(`${base(projectSlug)}/${requestId}/duplicate`)
};
