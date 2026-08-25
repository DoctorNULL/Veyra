import { apiClient } from "./api";
import type { Cookie, CreateCookieInput, UpdateCookieInput } from "../models/authentication";

const base = (projectSlug: string) => `/api/projects/${encodeURIComponent(projectSlug)}/cookies`;

export const cookiesApi = {
  list: (projectSlug: string) => apiClient.get<Cookie[]>(base(projectSlug)),

  /** Manually add a cookie to the jar (Phase 12 "Add cookie" form). */
  create: (projectSlug: string, input: CreateCookieInput) =>
    apiClient.post<Cookie>(base(projectSlug), input),

  /** Edit a cookie in place (Phase 12 inline edit). */
  update: (projectSlug: string, cookieId: string, patch: UpdateCookieInput) =>
    apiClient.patch<Cookie>(`${base(projectSlug)}/${cookieId}`, patch),

  /** Remove a single cookie by id. */
  remove: (projectSlug: string, cookieId: string) =>
    apiClient.delete<void>(`${base(projectSlug)}/${cookieId}`),

  /** Clear every cookie for one domain (Phase 12 per-domain clear). */
  clearByDomain: (projectSlug: string, domain: string) =>
    apiClient.delete<void>(`${base(projectSlug)}?domain=${encodeURIComponent(domain)}`),

  /** Clear the entire cookie jar. */
  clear: (projectSlug: string) => apiClient.delete<void>(base(projectSlug))
};
