import { apiClient } from "./api";
import type { Environment } from "../models/variable";

const base = (projectSlug: string) => `/api/projects/${encodeURIComponent(projectSlug)}/environments`;

export const environmentsApi = {
  list: (projectSlug: string) => apiClient.get<Environment[]>(base(projectSlug)),

  create: (projectSlug: string, name: string) => apiClient.post<Environment>(base(projectSlug), { name }),

  /** General PATCH — supports name rename AND/OR verifyTls override (Phase 12). */
  update: (projectSlug: string, environmentId: string, patch: { name?: string; verifyTls?: boolean | null }) =>
    apiClient.patch<Environment>(`${base(projectSlug)}/${environmentId}`, patch),

  /** Convenience alias used by VariablesStore rename action. */
  rename: (projectSlug: string, environmentId: string, name: string) =>
    apiClient.patch<Environment>(`${base(projectSlug)}/${environmentId}`, { name }),

  remove: (projectSlug: string, environmentId: string) =>
    apiClient.delete<void>(`${base(projectSlug)}/${environmentId}`)
};
