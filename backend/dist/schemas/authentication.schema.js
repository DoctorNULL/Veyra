import { z } from "zod";
/**
 * Spec Section 18 (Phase 5): a project's login/refresh/fallback wiring. This
 * is a singleton (nullable on the project, not an array) — one active auth
 * configuration per project, parallel to `activeEnvironmentId`.
 *
 * `loginRequestId`/`refreshRequestId`/`fallbackLoginRequestId` reference an
 * existing `RequestDefinition.id`. Existence is validated in the service
 * layer against `project.requests` (schemas have no cross-field project
 * context), matching how `activeEnvironmentId` is validated in project.service.ts.
 */
export const authenticationConfigSchema = z.object({
    enabled: z.boolean().default(false),
    loginRequestId: z.string().uuid().nullable().default(null),
    refreshRequestId: z.string().uuid().nullable().default(null),
    fallbackLoginRequestId: z.string().uuid().nullable().default(null),
    /** The variable name a successful login/refresh/fallback must populate. */
    tokenVariableName: z
        .string()
        .trim()
        .min(1, "Token variable name is required")
        .max(100)
        .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, "Token variable name must start with a letter or underscore and contain only letters, numbers, and underscores")
        .default("ACCESS_TOKEN"),
    /**
     * Where the resolved token gets placed on every outgoing request — the
     * user picks the mechanism their API actually expects, not just headers.
     * `header`/`queryParam` add a header or query param named `injectionName`;
     * `body` sets a field named `injectionName` inside a JSON or form body
     * (a `raw`/`none` body has no field to set, so injection is a no-op there).
     */
    injectionLocation: z.enum(["header", "queryParam", "body"]).default("header"),
    /** Header name, query param name, or JSON/form body field name, depending on `injectionLocation`. */
    injectionName: z.string().trim().min(1, "Field name is required").max(200).default("Authorization"),
    /** Resolved via the normal `$NAME$` engine — e.g. `Bearer $ACCESS_TOKEN$`. */
    injectionValueTemplate: z.string().trim().min(1, "Value template is required").max(500).default("Bearer $ACCESS_TOKEN$"),
    /** On a 401, try refresh → login → fallback (in that order, skipping unset ones) then retry once. */
    refreshOn401: z.boolean().default(true),
    /**
     * A second, independent reauth trigger alongside `refreshOn401`: some APIs
     * signal an expired token via a 200 with an error message in the body
     * rather than a 401 status. Null/empty disables this trigger; matching is
     * a case-insensitive substring search over the raw response body.
     */
    reauthTriggerKeyword: z.string().trim().max(200).nullable().default("Expired")
});
export const setAuthenticationConfigSchema = authenticationConfigSchema;
//# sourceMappingURL=authentication.schema.js.map