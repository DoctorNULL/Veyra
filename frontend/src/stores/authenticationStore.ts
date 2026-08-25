import { create } from "zustand";
import { authenticationApi } from "../services/authenticationApi";
import { cookiesApi } from "../services/cookiesApi";
import { emptyAuthenticationConfig } from "../models/authentication";
import type { AuthenticationConfig, Cookie, CreateCookieInput, UpdateCookieInput } from "../models/authentication";

interface AuthenticationState {
  projectSlug: string | null;
  config: AuthenticationConfig | null;
  cookies: Cookie[];
  loading: boolean;
  error: string | null;

  load: (projectSlug: string) => Promise<void>;
  saveConfig: (patch: Partial<AuthenticationConfig>) => Promise<void>;
  clearConfig: () => Promise<void>;
  /** Manually add a cookie to the jar (Phase 12 "Add cookie" form). */
  createCookie: (input: CreateCookieInput) => Promise<Cookie>;
  /** Edit a cookie in place (Phase 12 inline edit). */
  updateCookie: (cookieId: string, patch: UpdateCookieInput) => Promise<void>;
  removeCookie: (cookieId: string) => Promise<void>;
  /** Clear only the cookies matching a given domain (Phase 12 per-domain clear). */
  clearCookiesByDomain: (domain: string) => Promise<void>;
  clearCookies: () => Promise<void>;
}

export const useAuthenticationStore = create<AuthenticationState>((set, get) => ({
  projectSlug: null,
  config: null,
  cookies: [],
  loading: false,
  error: null,

  load: async (projectSlug) => {
    set({ loading: true, error: null, projectSlug });
    try {
      const [config, cookies] = await Promise.all([
        authenticationApi.get(projectSlug),
        cookiesApi.list(projectSlug)
      ]);
      set({ config, cookies, loading: false });
    } catch (error) {
      set({ loading: false, error: error instanceof Error ? error.message : "Failed to load authentication" });
    }
  },

  saveConfig: async (patch) => {
    const { projectSlug, config } = get();
    if (!projectSlug) throw new Error("No active project");
    const next = { ...(config ?? emptyAuthenticationConfig()), ...patch };
    const saved = await authenticationApi.set(projectSlug, next);
    set({ config: saved });
  },

  clearConfig: async () => {
    const { projectSlug } = get();
    if (!projectSlug) throw new Error("No active project");
    await authenticationApi.clear(projectSlug);
    set({ config: null });
  },

  createCookie: async (input) => {
    const { projectSlug, cookies } = get();
    if (!projectSlug) throw new Error("No active project");
    const created = await cookiesApi.create(projectSlug, input);
    set({ cookies: [...cookies, created] });
    return created;
  },

  updateCookie: async (cookieId, patch) => {
    const { projectSlug, cookies } = get();
    if (!projectSlug) throw new Error("No active project");
    const updated = await cookiesApi.update(projectSlug, cookieId, patch);
    set({ cookies: cookies.map((c) => (c.id === cookieId ? updated : c)) });
  },

  removeCookie: async (cookieId) => {
    const { projectSlug, cookies } = get();
    if (!projectSlug) throw new Error("No active project");
    await cookiesApi.remove(projectSlug, cookieId);
    set({ cookies: cookies.filter((c) => c.id !== cookieId) });
  },

  clearCookiesByDomain: async (domain) => {
    const { projectSlug, cookies } = get();
    if (!projectSlug) throw new Error("No active project");
    await cookiesApi.clearByDomain(projectSlug, domain);
    set({ cookies: cookies.filter((c) => c.domain !== domain) });
  },

  clearCookies: async () => {
    const { projectSlug } = get();
    if (!projectSlug) throw new Error("No active project");
    await cookiesApi.clear(projectSlug);
    set({ cookies: [] });
  }
}));
