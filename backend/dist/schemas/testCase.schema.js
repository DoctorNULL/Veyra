import { z } from "zod";
import { headerSchema, pathParamSchema, queryParamSchema } from "./common.schema.js";
import { requestBodySchema } from "./request.schema.js";
/**
 * Spec Section 27 / Phase 6: built-in assertion types only. A "custom" (user
 * JS) variant can be added here later without reshaping — deferred for the
 * same reason Phase 5 deferred pre-request scripts (no JS sandbox chosen yet).
 */
const assertionIdSchema = z.string().trim().min(1).max(100);
export const assertionSchema = z.discriminatedUnion("type", [
    z.object({
        id: assertionIdSchema,
        type: z.literal("status_code_equals"),
        expectedStatusCode: z.number().int().min(100).max(599)
    }),
    z.object({
        id: assertionIdSchema,
        type: z.literal("header_equals"),
        headerName: z.string().trim().min(1).max(200),
        expectedValue: z.string().max(2000),
        /** Only governs the value comparison — header name lookup is always case-insensitive. */
        caseSensitive: z.boolean().default(false)
    }),
    z.object({
        id: assertionIdSchema,
        type: z.literal("header_contains"),
        headerName: z.string().trim().min(1).max(200),
        expectedSubstring: z.string().max(2000),
        caseSensitive: z.boolean().default(false)
    }),
    z.object({
        id: assertionIdSchema,
        type: z.literal("body_matches_regex"),
        pattern: z.string().trim().min(1).max(2000),
        flags: z.string().max(10).default("")
    }),
    z.object({
        id: assertionIdSchema,
        type: z.literal("body_jsonpath_equals"),
        jsonPath: z.string().trim().min(1).max(500),
        expectedValue: z.string().max(2000)
    }),
    z.object({
        id: assertionIdSchema,
        type: z.literal("body_jsonpath_matches"),
        jsonPath: z.string().trim().min(1).max(500),
        pattern: z.string().trim().min(1).max(2000),
        flags: z.string().max(10).default("")
    }),
    z.object({
        id: assertionIdSchema,
        type: z.literal("body_json_schema"),
        /** A JSON Schema document, validated with ajv at run time. */
        schema: z.record(z.string(), z.unknown())
    }),
    z.object({
        id: assertionIdSchema,
        type: z.literal("response_time_under"),
        maxMs: z.number().int().positive()
    })
]);
export const mutationTypeSchema = z.enum([
    "none",
    "removed_fields",
    "added_fields",
    "overflow_payload",
    "type_mutation",
    "empty_payload",
    "custom"
]);
export const testCaseSchema = z.object({
    id: z.string().uuid(),
    requestId: z.string().uuid(),
    name: z.string().trim().min(1, "Test case name is required").max(200),
    description: z.string().max(2000).default(""),
    source: z.enum(["generated", "manual"]).default("manual"),
    mutationType: mutationTypeSchema.default("none"),
    mutationDescription: z.string().max(2000).default(""),
    headers: z.array(headerSchema).optional(),
    queryParams: z.array(queryParamSchema).optional(),
    pathParams: z.array(pathParamSchema).optional(),
    body: requestBodySchema.optional(),
    enabled: z.boolean().default(true),
    assertions: z.array(assertionSchema).default([]),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime()
});
const testCaseDraftSchema = testCaseSchema.omit({ id: true, createdAt: true, updatedAt: true });
// Never wrap in .partial() here — see updateRequestSchema's comment in
// request.schema.ts for why that would silently drop every .default().
export const createTestCaseSchema = testCaseDraftSchema;
export const updateTestCaseSchema = testCaseDraftSchema.partial().refine((value) => Object.keys(value).length > 0, { message: "No changes supplied" });
export const generateTestCasesSchema = z.object({
    requestId: z.string().uuid(),
    strategies: z.array(z.enum(["baseline", "removed_fields", "added_fields", "overflow_payload"])).optional()
});
export const runTestCasesSchema = z.object({
    testCaseIds: z.array(z.string().uuid()).min(1, "Select at least one test case")
});
//# sourceMappingURL=testCase.schema.js.map