/**
 * Hand-rolled `Set-Cookie` parsing and matching (spec Section 18, Phase 5;
 * expanded to a browser-grade jar in Phase 12) — consistent with
 * `variables/randomValues.ts`'s precedent of a small hand-written
 * implementation over a dependency for a well-contained need.
 *
 * Domain/path matching here is a deliberate simplification of RFC 6265 (no
 * public-suffix list): sufficient for a local dev tool replaying cookies it
 * captured itself, not a general-purpose browser-grade cookie jar — but
 * host-only vs. domain-cookie matching, `Secure` enforcement, and rejecting a
 * cross-host `Domain` attribute are all implemented, matching real browser
 * behavior for the cases a local API client actually encounters.
 */

export type SameSite = "Strict" | "Lax" | "None";
export type CookiePriority = "Low" | "Medium" | "High";

export interface ParsedCookie {
  name: string;
  value: string;
  domain: string;
  path: string;
  /** Null means a session cookie — no `Expires`/`Max-Age` attribute was present. */
  expiresAt: string | null;
  secure: boolean;
  httpOnly: boolean;
  sameSite: SameSite | null;
  priority: CookiePriority | null;
  /** True when no `Domain` attribute was given — an exact-host-only cookie, not a domain cookie. */
  hostOnly: boolean;
}

/** A `Set-Cookie` header this jar declined to store, and why — surfaced by the Cookie Inspector. */
export interface RejectedCookie {
  name: string;
  reason: string;
}

interface CookieLike {
  domain: string;
  path: string;
  expiresAt: string | null;
  secure: boolean;
  hostOnly: boolean;
}

/**
 * Parses one `Set-Cookie` header value. `requestHost` supplies the domain for
 * a host-only cookie (no `Domain` attribute given) and is also the boundary
 * a response is allowed to set cookies for: a response from `api.example.com`
 * cannot set a cookie for `Domain=evil.com` (or any host that isn't itself or
 * a parent domain of itself) — that attempt is rejected, matching browser
 * behavior, rather than silently stored. Never throws — a malformed header
 * (no `name=value` segment) yields `null`, matching `extraction.ts`'s
 * never-throw convention; a rejected cross-host `Domain` yields a
 * `RejectedCookie` instead of a `ParsedCookie`.
 */
export function parseSetCookieHeader(raw: string, requestHost: string): ParsedCookie | RejectedCookie | null {
  const segments = raw.split(";").map((segment) => segment.trim());
  const [firstSegment, ...attributeSegments] = segments;
  if (!firstSegment) {
    return null;
  }

  const equalsIndex = firstSegment.indexOf("=");
  if (equalsIndex <= 0) {
    return null;
  }

  const name = firstSegment.slice(0, equalsIndex).trim();
  const value = firstSegment.slice(equalsIndex + 1).trim();
  if (!name) {
    return null;
  }

  const cookie: ParsedCookie = {
    name,
    value,
    domain: requestHost,
    path: "/",
    expiresAt: null,
    secure: false,
    httpOnly: false,
    sameSite: null,
    priority: null,
    hostOnly: true
  };

  let explicitDomain: string | null = null;

  for (const attribute of attributeSegments) {
    const [rawKey, ...rest] = attribute.split("=");
    const key = rawKey.trim().toLowerCase();
    const attributeValue = rest.join("=").trim();

    switch (key) {
      case "domain":
        if (attributeValue) {
          explicitDomain = attributeValue.replace(/^\./, "").toLowerCase();
        }
        break;
      case "path":
        if (attributeValue) {
          cookie.path = attributeValue;
        }
        break;
      case "secure":
        cookie.secure = true;
        break;
      case "httponly":
        cookie.httpOnly = true;
        break;
      case "samesite": {
        const normalized = attributeValue.toLowerCase();
        if (normalized === "strict") cookie.sameSite = "Strict";
        else if (normalized === "lax") cookie.sameSite = "Lax";
        else if (normalized === "none") cookie.sameSite = "None";
        break;
      }
      case "priority": {
        const normalized = attributeValue.toLowerCase();
        if (normalized === "low") cookie.priority = "Low";
        else if (normalized === "medium") cookie.priority = "Medium";
        else if (normalized === "high") cookie.priority = "High";
        break;
      }
      case "max-age": {
        const seconds = Number(attributeValue);
        if (Number.isFinite(seconds)) {
          cookie.expiresAt = new Date(Date.now() + seconds * 1000).toISOString();
        }
        break;
      }
      case "expires": {
        // Max-Age takes precedence over Expires when both are present (RFC 6265 §5.3);
        // only apply Expires if Max-Age hasn't already set expiresAt.
        if (cookie.expiresAt === null) {
          const parsed = new Date(attributeValue);
          if (!Number.isNaN(parsed.getTime())) {
            cookie.expiresAt = parsed.toISOString();
          }
        }
        break;
      }
      default:
        break;
    }
  }

  if (explicitDomain !== null) {
    const host = requestHost.toLowerCase();
    const withinBounds = host === explicitDomain || host.endsWith(`.${explicitDomain}`);
    if (!withinBounds) {
      return { name, reason: `Domain mismatch: "${requestHost}" cannot set a cookie for "${explicitDomain}"` };
    }
    cookie.domain = explicitDomain;
    cookie.hostOnly = false;
  }

  return cookie;
}

/** True when a cookie's expiry has passed — a `Max-Age=0`/past-`Expires` deletion request. */
export function isExpired(cookie: { expiresAt: string | null }, now: Date = new Date()): boolean {
  return cookie.expiresAt !== null && new Date(cookie.expiresAt).getTime() <= now.getTime();
}

/**
 * Whether `cookie` applies to a request against `hostname`/`path`/scheme.
 * A host-only cookie (no `Domain` attribute when captured) requires an exact
 * host match — a domain cookie also matches subdomains. A `Secure` cookie is
 * never sent to a non-HTTPS target, regardless of domain/path match.
 */
export function matchesRequest(cookie: CookieLike, hostname: string, path: string, isSecureContext: boolean): boolean {
  if (cookie.secure && !isSecureContext) {
    return false;
  }
  const domainMatch = cookie.hostOnly
    ? hostname === cookie.domain
    : hostname === cookie.domain || hostname.endsWith(`.${cookie.domain}`);
  const cookiePath = cookie.path.endsWith("/") ? cookie.path : `${cookie.path}/`;
  const pathMatch = path === cookie.path || path.startsWith(cookiePath) || `${path}/`.startsWith(cookiePath);
  return domainMatch && pathMatch;
}

/** Builds a `Cookie:` header value from every cookie matching the request, or `undefined` if none do. */
export function buildCookieHeaderValue(
  cookies: Array<{ name: string; value: string; domain: string; path: string; expiresAt: string | null; secure: boolean; hostOnly: boolean }>,
  hostname: string,
  path: string,
  isSecureContext: boolean
): string | undefined {
  const now = new Date();
  const matching = cookies.filter(
    (cookie) => !isExpired(cookie, now) && matchesRequest(cookie, hostname, path, isSecureContext)
  );
  if (matching.length === 0) {
    return undefined;
  }
  return matching.map((cookie) => `${cookie.name}=${cookie.value}`).join("; ");
}

/**
 * Combines a jar-derived `Cookie:` header value with an explicit one from
 * the request itself, so an explicit `Cookie` header on a request augments
 * the jar rather than silently replacing it — jar cookies are still sent for
 * any name the request didn't already set; a name present in both keeps the
 * request's own value.
 */
export function mergeCookieHeaderValues(jarValue: string | undefined, explicitValue: string | undefined): string | undefined {
  const merged = new Map<string, string>();
  for (const source of [jarValue, explicitValue]) {
    for (const pair of (source ?? "").split(";")) {
      const equalsIndex = pair.indexOf("=");
      if (equalsIndex > 0) {
        merged.set(pair.slice(0, equalsIndex).trim(), pair.slice(equalsIndex + 1).trim());
      }
    }
  }
  if (merged.size === 0) {
    return undefined;
  }
  return [...merged.entries()].map(([name, value]) => `${name}=${value}`).join("; ");
}
