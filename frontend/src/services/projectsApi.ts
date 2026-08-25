import { apiClient } from "./api";
import type { Project, ProjectBundle, ProjectListResult, ProjectSettings } from "../models/project";

export const projectsApi = {
  list: () => apiClient.get<ProjectListResult>("/api/projects"),

  get: (slug: string) => apiClient.get<Project>(`/api/projects/${encodeURIComponent(slug)}`),

  create: (input: { name: string; description?: string }) =>
    apiClient.post<Project>("/api/projects", input),

  update: (
    slug: string,
    input: {
      name?: string;
      description?: string;
      activeEnvironmentId?: string | null;
      settings?: Partial<ProjectSettings>;
    }
  ) => apiClient.patch<Project>(`/api/projects/${encodeURIComponent(slug)}`, input),

  remove: (slug: string) => apiClient.delete<void>(`/api/projects/${encodeURIComponent(slug)}`),

  duplicate: (slug: string, name?: string) =>
    apiClient.post<Project>(`/api/projects/${encodeURIComponent(slug)}/duplicate`, name ? { name } : {}),

  export: (slug: string, includeSecrets: boolean) =>
    apiClient.get<ProjectBundle>(
      `/api/projects/${encodeURIComponent(slug)}/export?includeSecrets=${includeSecrets}`
    ),

  import: (bundle: unknown, name?: string) =>
    apiClient.post<Project>("/api/projects/import", name ? { bundle, name } : { bundle })
};
