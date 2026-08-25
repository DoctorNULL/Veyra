import { z } from "zod";

export const sameSiteSchema = z.enum(["Strict", "Lax", "None"]);
export const cookiePrioritySchema = z.enum(["Low", "Medium", "High"]);

/**
 * Spec Section 18 (Phase 5), expanded to a browser-grade jar in Phase 12: a
 * cookie captured from a response's `Set-Cookie` header, replayed on later
 * requests to a matching host/path. Domain/path matching is a documented
 * simplification of RFC 6265 (see cookies/cookieJar.ts) — no public-suffix
 * list — but host-only vs. domain-cookie matching, `Secure` enforcement, and
 * `SameSite`/`Priority` are all real, not just stored-and-ignored.
 */
export const cookieSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(200),
  value: z.string().max(4000),
  /** Host the cookie applies to — the response's hostname if `Set-Cookie` omitted `Domain`. */
  domain: z.string().trim().min(1).max(255),
  path: z.string().trim().min(1).max(500).default("/"),
  /** Null means a session cookie (no `Expires`/`Max-Age` given). */
  expiresAt: z.string().datetime().nullable().default(null),
  secure: z.boolean().default(false),
  httpOnly: z.boolean().default(false),
  sameSite: sameSiteSchema.nullable().default(null),
  priority: cookiePrioritySchema.nullable().default(null),
  /** True when no `Domain` attribute was given — an exact-host-only cookie, not a domain cookie.
   *  Defaults to `false` for cookies captured before this field existed (a domain-cookie match is
   *  the more permissive of the two, so an old entry keeps working exactly as it did before). */
  hostOnly: z.boolean().default(false),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime()
});

export type Cookie = z.infer<typeof cookieSchema>;

// `cookieSchema` already makes every field but name/value/domain optional via
// `.default(...)` — wrapping it in `.partial()` here would be the same zod
// trap documented in schemas/request.schema.ts: `.partial()` wraps each
// field in `ZodOptional`, which short-circuits on `undefined` *before* the
// inner `.default()` ever runs, silently breaking the defaults. Using the
// omitted schema as-is keeps them.

/** Manual "Add cookie" form (Phase 12) — identity/timestamp fields are server-assigned. */
export const createCookieSchema = cookieSchema.omit({ id: true, createdAt: true, updatedAt: true });

/** Edit-in-place (Phase 12): every field optional except that at least one must be present — this
 *  is the one legitimate use of `.partial()` here, since a PATCH-style update means "leave the
 *  field alone if omitted," not "reset it to its schema default." */
export const updateCookieSchema = createCookieSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, { message: "No changes supplied" });

export type CreateCookieInput = z.infer<typeof createCookieSchema>;
export type UpdateCookieInput = z.infer<typeof updateCookieSchema>;
