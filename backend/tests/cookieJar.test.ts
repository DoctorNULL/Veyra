import { describe, expect, it } from "vitest";
import { buildCookieHeaderValue, isExpired, matchesRequest, parseSetCookieHeader } from "../src/cookies/cookieJar.js";

describe("parseSetCookieHeader", () => {
  it("parses a basic name=value cookie with no attributes as host-only", () => {
    const cookie = parseSetCookieHeader("session=abc123", "api.example.com");
    expect(cookie).toEqual({
      name: "session",
      value: "abc123",
      domain: "api.example.com",
      path: "/",
      expiresAt: null,
      secure: false,
      httpOnly: false,
      sameSite: null,
      priority: null,
      hostOnly: true
    });
  });

  it("parses Domain, Path, Secure and HttpOnly attributes", () => {
    const cookie = parseSetCookieHeader(
      "token=xyz; Domain=example.com; Path=/api; Secure; HttpOnly",
      "api.example.com"
    );
    expect(cookie).toMatchObject({
      name: "token",
      value: "xyz",
      domain: "example.com",
      path: "/api",
      secure: true,
      httpOnly: true,
      hostOnly: false
    });
  });

  it("parses SameSite and Priority", () => {
    const cookie = parseSetCookieHeader("token=xyz; SameSite=Strict; Priority=High", "api.example.com");
    expect(cookie).toMatchObject({ sameSite: "Strict", priority: "High" });
  });

  it("ignores an unrecognized SameSite/Priority value rather than rejecting the cookie", () => {
    const cookie = parseSetCookieHeader("token=xyz; SameSite=Bogus; Priority=Bogus", "api.example.com");
    expect(cookie).toMatchObject({ sameSite: null, priority: null });
  });

  it("strips a leading dot from Domain", () => {
    const cookie = parseSetCookieHeader("token=xyz; Domain=.example.com", "api.example.com");
    expect(cookie && "domain" in cookie ? cookie.domain : undefined).toBe("example.com");
  });

  it("rejects a Domain that isn't the response's own host or a parent of it", () => {
    const result = parseSetCookieHeader("token=xyz; Domain=evil.com", "api.example.com");
    expect(result).toMatchObject({ name: "token", reason: expect.stringContaining("Domain mismatch") });
  });

  it("accepts a Domain that is a parent of the response's own host", () => {
    const cookie = parseSetCookieHeader("token=xyz; Domain=example.com", "api.example.com");
    expect(cookie).toMatchObject({ domain: "example.com", hostOnly: false });
  });

  it("converts Max-Age to an absolute expiresAt", () => {
    const before = Date.now();
    const cookie = parseSetCookieHeader("token=xyz; Max-Age=3600", "api.example.com");
    const expiresAt = new Date((cookie as { expiresAt: string }).expiresAt).getTime();
    expect(expiresAt).toBeGreaterThan(before + 3500 * 1000);
    expect(expiresAt).toBeLessThan(before + 3700 * 1000);
  });

  it("parses an RFC 1123 Expires date", () => {
    const cookie = parseSetCookieHeader("token=xyz; Expires=Wed, 21 Oct 2026 07:28:00 GMT", "api.example.com");
    expect((cookie as { expiresAt: string }).expiresAt).toBe(new Date("Wed, 21 Oct 2026 07:28:00 GMT").toISOString());
  });

  it("prefers Max-Age over Expires when both are present", () => {
    const cookie = parseSetCookieHeader(
      "token=xyz; Expires=Wed, 21 Oct 2020 07:28:00 GMT; Max-Age=3600",
      "api.example.com"
    );
    // Max-Age (future, relative to now) wins over the long-past Expires date.
    expect(new Date((cookie as { expiresAt: string }).expiresAt).getTime()).toBeGreaterThan(Date.now());
  });

  it("treats Max-Age=0 as an immediate-expiry deletion request", () => {
    const cookie = parseSetCookieHeader("token=xyz; Max-Age=0", "api.example.com");
    expect(isExpired(cookie as { expiresAt: string | null })).toBe(true);
  });

  it("returns null for a header with no name=value segment", () => {
    expect(parseSetCookieHeader("Secure; HttpOnly", "api.example.com")).toBeNull();
    expect(parseSetCookieHeader("", "api.example.com")).toBeNull();
  });

  it("handles a value that itself contains an equals sign", () => {
    const cookie = parseSetCookieHeader("state=a=b=c", "api.example.com");
    expect(cookie).toMatchObject({ name: "state", value: "a=b=c" });
  });
});

describe("matchesRequest", () => {
  const domainCookie = { domain: "example.com", path: "/api", expiresAt: null, secure: false, hostOnly: false };
  const hostOnlyCookie = { domain: "api.example.com", path: "/api", expiresAt: null, secure: false, hostOnly: true };

  it("matches an exact domain and path", () => {
    expect(matchesRequest(domainCookie, "example.com", "/api", false)).toBe(true);
  });

  it("a domain cookie matches a subdomain of the cookie's domain", () => {
    expect(matchesRequest(domainCookie, "auth.example.com", "/api", false)).toBe(true);
  });

  it("a host-only cookie does NOT match a subdomain, only its exact host", () => {
    expect(matchesRequest(hostOnlyCookie, "auth.api.example.com", "/api", false)).toBe(false);
    expect(matchesRequest(hostOnlyCookie, "api.example.com", "/api", false)).toBe(true);
  });

  it("does not match an unrelated domain", () => {
    expect(matchesRequest(domainCookie, "other.com", "/api", false)).toBe(false);
  });

  it("matches a deeper path under the cookie's path", () => {
    expect(matchesRequest(domainCookie, "example.com", "/api/users", false)).toBe(true);
  });

  it("does not match a shallower, unrelated path", () => {
    expect(matchesRequest(domainCookie, "example.com", "/other", false)).toBe(false);
  });

  it("root-path cookies match every path", () => {
    expect(matchesRequest({ ...domainCookie, path: "/" }, "example.com", "/anything/deep", false)).toBe(true);
  });

  it("a Secure cookie is not sent to a non-HTTPS target", () => {
    const secureCookie = { ...domainCookie, secure: true };
    expect(matchesRequest(secureCookie, "example.com", "/api", false)).toBe(false);
    expect(matchesRequest(secureCookie, "example.com", "/api", true)).toBe(true);
  });

  it("a non-Secure cookie is sent to both HTTP and HTTPS targets", () => {
    expect(matchesRequest(domainCookie, "example.com", "/api", false)).toBe(true);
    expect(matchesRequest(domainCookie, "example.com", "/api", true)).toBe(true);
  });
});

describe("buildCookieHeaderValue", () => {
  it("joins multiple matching cookies with '; '", () => {
    const cookies = [
      { name: "a", value: "1", domain: "example.com", path: "/", expiresAt: null, secure: false, hostOnly: false },
      { name: "b", value: "2", domain: "example.com", path: "/", expiresAt: null, secure: false, hostOnly: false }
    ];
    expect(buildCookieHeaderValue(cookies, "example.com", "/", false)).toBe("a=1; b=2");
  });

  it("excludes expired cookies", () => {
    const cookies = [
      {
        name: "a",
        value: "1",
        domain: "example.com",
        path: "/",
        expiresAt: new Date(Date.now() - 1000).toISOString(),
        secure: false,
        hostOnly: false
      }
    ];
    expect(buildCookieHeaderValue(cookies, "example.com", "/", false)).toBeUndefined();
  });

  it("excludes a Secure cookie from a non-HTTPS request", () => {
    const cookies = [
      { name: "a", value: "1", domain: "example.com", path: "/", expiresAt: null, secure: true, hostOnly: false }
    ];
    expect(buildCookieHeaderValue(cookies, "example.com", "/", false)).toBeUndefined();
    expect(buildCookieHeaderValue(cookies, "example.com", "/", true)).toBe("a=1");
  });

  it("returns undefined when nothing matches", () => {
    const cookies = [
      { name: "a", value: "1", domain: "other.com", path: "/", expiresAt: null, secure: false, hostOnly: false }
    ];
    expect(buildCookieHeaderValue(cookies, "example.com", "/", false)).toBeUndefined();
  });

  it("returns undefined for an empty jar", () => {
    expect(buildCookieHeaderValue([], "example.com", "/", false)).toBeUndefined();
  });
});
