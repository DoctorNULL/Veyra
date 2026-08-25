import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthenticationStore } from "./authenticationStore";
import { authenticationApi } from "../services/authenticationApi";
import { cookiesApi } from "../services/cookiesApi";
import { emptyAuthenticationConfig } from "../models/authentication";
import type { AuthenticationConfig, Cookie } from "../models/authentication";

vi.mock("../services/authenticationApi", () => ({
  authenticationApi: { get: vi.fn(), set: vi.fn(), clear: vi.fn() }
}));
vi.mock("../services/cookiesApi", () => ({
  cookiesApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), clearByDomain: vi.fn(), clear: vi.fn() }
}));

const authMock = vi.mocked(authenticationApi);
const cookiesMock = vi.mocked(cookiesApi);

function cookie(overrides: Partial<Cookie> = {}): Cookie {
  return {
    id: "cookie-1",
    name: "session",
    value: "abc",
    domain: "example.com",
    path: "/",
    expiresAt: null,
    secure: false,
    httpOnly: false,
    sameSite: null,
    priority: null,
    hostOnly: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides
  };
}

function config(overrides: Partial<AuthenticationConfig> = {}): AuthenticationConfig {
  return { ...emptyAuthenticationConfig(), enabled: true, loginRequestId: "req-1", ...overrides };
}

beforeEach(() => {
  vi.clearAllMocks();
  useAuthenticationStore.setState({ projectSlug: null, config: null, cookies: [], loading: false, error: null });
  authMock.get.mockResolvedValue(null);
  cookiesMock.list.mockResolvedValue([]);
});

describe("load", () => {
  it("loads config and cookies together", async () => {
    authMock.get.mockResolvedValue(config());
    cookiesMock.list.mockResolvedValue([cookie()]);

    await useAuthenticationStore.getState().load("demo");

    const state = useAuthenticationStore.getState();
    expect(state.config?.loginRequestId).toBe("req-1");
    expect(state.cookies).toHaveLength(1);
  });

  it("surfaces a load failure without throwing", async () => {
    authMock.get.mockRejectedValue(new Error("network down"));

    await useAuthenticationStore.getState().load("demo");

    expect(useAuthenticationStore.getState().error).toBe("network down");
  });
});

describe("saveConfig", () => {
  it("merges a patch onto the default config when none exists yet", async () => {
    useAuthenticationStore.setState({ projectSlug: "demo", config: null });
    authMock.set.mockResolvedValue(config({ enabled: true }));

    await useAuthenticationStore.getState().saveConfig({ enabled: true, loginRequestId: "req-1" });

    expect(authMock.set).toHaveBeenCalledWith(
      "demo",
      expect.objectContaining({ enabled: true, loginRequestId: "req-1" })
    );
    expect(useAuthenticationStore.getState().config?.enabled).toBe(true);
  });

  it("merges a patch onto the existing config", async () => {
    useAuthenticationStore.setState({ projectSlug: "demo", config: config() });
    authMock.set.mockResolvedValue(config({ refreshOn401: false }));

    await useAuthenticationStore.getState().saveConfig({ refreshOn401: false });

    expect(authMock.set).toHaveBeenCalledWith("demo", expect.objectContaining({ refreshOn401: false, loginRequestId: "req-1" }));
  });
});

describe("clearConfig", () => {
  it("resets the config to null", async () => {
    useAuthenticationStore.setState({ projectSlug: "demo", config: config() });
    authMock.clear.mockResolvedValue(undefined);

    await useAuthenticationStore.getState().clearConfig();

    expect(useAuthenticationStore.getState().config).toBeNull();
  });
});

describe("cookies", () => {
  it("removes a single cookie", async () => {
    useAuthenticationStore.setState({ projectSlug: "demo", cookies: [cookie()] });
    cookiesMock.remove.mockResolvedValue(undefined);

    await useAuthenticationStore.getState().removeCookie("cookie-1");

    expect(useAuthenticationStore.getState().cookies).toEqual([]);
  });

  it("clears every cookie", async () => {
    useAuthenticationStore.setState({ projectSlug: "demo", cookies: [cookie(), cookie({ id: "cookie-2" })] });
    cookiesMock.clear.mockResolvedValue(undefined);

    await useAuthenticationStore.getState().clearCookies();

    expect(useAuthenticationStore.getState().cookies).toEqual([]);
  });
});
