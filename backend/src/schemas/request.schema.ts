import { z } from "zod";
import { headerSchema, pathParamSchema, queryParamSchema } from "./common.schema.js";

export const httpMethodSchema = z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]);

/** Spec Section 10: request body representations. */
export const requestBodySchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("none") }),
  z.object({ mode: z.literal("json"), content: z.string().max(1_000_000).default("") }),
  z.object({
    mode: z.literal("form-urlencoded"),
    fields: z.array(headerSchema).default([])
  }),
  z.object({
    mode: z.literal("multipart"),
    // File fields are a later addition; text-only for now.
    fields: z.array(headerSchema).default([])
  }),
  z.object({
    mode: z.literal("raw"),
    content: z.string().max(1_000_000).default(""),
    contentType: z.string().max(200).default("text/plain")
  })
]);

export const emptyBody = { mode: "none" as const };

/** Spec Section 11: stored now so Phase 6's test generator has a valid example to infer from. */
export const validResponseExampleSchema = z.object({
  expectedStatusCode: z.number().int().min(100).max(599).default(200),
  expectedContentType: z.string().max(200).default("application/json"),
  body: z.string().max(1_000_000).default("")
});

export const computationalPowerSchema = z.enum(["low", "mid", "high"]);
export const destructivenessSchema = z.enum(["safe", "potentially_destructive", "destructive"]);

/** Spec Section 17: captures a value from the response into a named variable. */
export const extractionRuleSchema = z.object({
  id: z.string().trim().min(1).max(100),
  variableName: z
    .string()
    .trim()
    .min(1, "Variable name is required")
    .max(100)
    .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, "Variable name must start with a letter or underscore and contain only letters, numbers, and underscores"),
  /** JSONPath, e.g. `$.access_token` or `$.data.user.id`. */
  jsonPath: z.string().trim().min(1, "JSONPath is required").max(500)
});

export type ExtractionRule = z.infer<typeof extractionRuleSchema>;

export const requestSchema = z.object({
  id: z.string().uuid(),
  categoryId: z.string().uuid().nullable().default(null),
  name: z.string().trim().min(1, "Request name is required").max(200),
  description: z.string().max(2000).default(""),

  method: httpMethodSchema,
  baseUrl: z.string().max(2000).default(""),
  /** e.g. `/users/{id}`; `{name}` placeholders are filled from pathParams. */
  route: z.string().max(2000).default(""),

  headers: z.array(headerSchema).default([]),
  queryParams: z.array(queryParamSchema).default([]),
  pathParams: z.array(pathParamSchema).default([]),
  body: requestBodySchema.default(emptyBody),

  validResponseExample: validResponseExampleSchema.nullable().default(null),
  /** Spec Section 17, run automatically after a successful Send. */
  extractionRules: z.array(extractionRuleSchema).default([]),

  /** Spec Section 12. */
  expectedResponseTimeMs: z.number().int().positive().default(1000),
  /** Spec Section 13. */
  computationalPower: computationalPowerSchema.default("mid"),
  /** Spec Section 27: gates which generated tests may run unattended. */
  destructiveness: destructivenessSchema.default("safe"),
  /**
   * TLS-verification override for this request (Phase 12). `null` means
   * "inherit the environment's/project's setting" — see
   * services/tlsResolution.ts for the full precedence.
   */
  verifyTls: z.boolean().nullable().default(null),

  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime()
});

export type Request = z.infer<typeof requestSchema>;
export type RequestBody = z.infer<typeof requestBodySchema>;
export type ValidResponseExample = z.infer<typeof validResponseExampleSchema>;

/** Fields the client supplies; everything identity/timestamp related is server-assigned. */
export const requestDraftSchema = requestSchema.omit({
  id: true,
  createdAt: true,
  updatedAt: true
});

// requestDraftSchema already makes every field but `name`/`method` optional
// via `.default(...)`. Wrapping it in `.partial()` here would be a zod trap:
// `.partial()` wraps each field in `ZodOptional`, and an omitted key then
// short-circuits to `undefined` *before* the inner `.default()` ever runs —
// so defaults would silently stop applying. Using the schema as-is keeps them.
export const createRequestSchema = requestDraftSchema;

export const updateRequestSchema = requestDraftSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: "No changes supplied" }
);

/**
 * Input for the ad-hoc execute endpoint: shaped like a request but without
 * `name`, so "Send" works on an unsaved draft (spec-implied Postman-style
 * workflow — nothing requires saving before you can try it).
 */
export const executeRequestSchema = z.object({
  method: httpMethodSchema,
  baseUrl: z.string().max(2000).default(""),
  route: z.string().max(2000).default(""),
  headers: z.array(headerSchema).default([]),
  queryParams: z.array(queryParamSchema).default([]),
  pathParams: z.array(pathParamSchema).default([]),
  body: requestBodySchema.default(emptyBody),
  extractionRules: z.array(extractionRuleSchema).default([]),
  /** TLS-verification override for an ad-hoc/unsaved Send (Phase 12); `null` inherits. */
  verifyTls: z.boolean().nullable().default(null)
});

export const categorySchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(200),
  description: z.string().max(2000).default(""),
  parentId: z.string().uuid().nullable().default(null),
  order: z.number().int().default(0),
  tags: z.array(z.string().trim()).default([]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime().optional()
});

export type Category = z.infer<typeof categorySchema>;

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required").max(200),
  description: z.string().max(2000).optional().default(""),
  parentId: z.string().uuid().nullable().optional().default(null),
  order: z.number().int().optional().default(0),
  tags: z.array(z.string().trim()).optional().default([])
});

export const updateCategorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required").max(200).optional(),
  description: z.string().max(2000).optional(),
  parentId: z.string().uuid().nullable().optional(),
  order: z.number().int().optional(),
  tags: z.array(z.string().trim()).optional()
}).refine((v) => Object.keys(v).length > 0, { message: "No category changes supplied" });

export const duplicateCategorySchema = z.object({
  name: z.string().trim().min(1).max(200).optional(),
  includeRequests: z.boolean().optional().default(true)
});

export const reorderCategoriesSchema = z.object({
  categoryIds: z.array(z.string().uuid()).min(1)
});

export const assignCategoryRequestsSchema = z.object({
  requestIds: z.array(z.string().uuid())
});
