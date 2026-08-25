import { apiClient } from "./api";
import type { AuthenticationConfig } from "../models/authentication";

const base = (projectSlug: string) => `/api/projects/${encodeURIComponent(projectSlug)}/authentication`;

export const authenticationApi = {
  get: (projectSlug: string) => apiClient.get<AuthenticationConfig | null>(base(projectSlug)),
  set: (projectSlug: string, config: AuthenticationConfig) =>
    apiClient.put<AuthenticationConfig>(base(projectSlug), config),
  clear: (projectSlug: string) => apiClient.delete<void>(base(projectSlug))
};
