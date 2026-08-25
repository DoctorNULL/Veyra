import { z } from "zod";
import { authenticationConfigSchema } from "./authentication.schema.js";
import { headerSchema } from "./common.schema.js";
import { cookieSchema } from "./cookie.schema.js";
import { reportFormatSchema } from "./report.schema.js";
import { categorySchema, requestSchema } from "./request.schema.js";
import { stressConfigSchema } from "./stressTest.schema.js";
import { testCaseSchema } from "./testCase.schema.js";
import { environmentSchema, variableSchema } from "./variable.schema.js";
/**
 * The on-disk shape of `projects/<slug>/project.json`.
 *
 * Collections owned by later build phases are declared here as permissive
 * slots so the file format is stable from the start: a later phase replaces
 * `z.unknown()` with its real schema without reshaping the container or
 * invalidating projects already saved to disk.
 */
export const PROJECT_SCHEMA_VERSION = 1;
export const projectSettingsSchema = z.object({
    /** Spec Section 12: default expected response time. */
    defaultExpectedResponseTimeMs: z.number().int().positive().default(1000),
    /** Hard ceiling on any single request; prevents a hung endpoint stalling a run. */
    requestTimeoutMs: z.number().int().positive().default(30_000),
    followRedirects: z.boolean().default(true),
    verifyTls: z.boolean().default(true),
    /** Spec Section 7: project-level default headers, merged under request headers. */
    defaultHeaders: z.array(headerSchema).default([]),
    /** Pre-selected format on the Reports page's export/archive controls. */
    defaultExportFormat: reportFormatSchema.default("html")
});
export const projectSchema = z.object({
    schemaVersion: z.literal(PROJECT_SCHEMA_VERSION),
    id: z.string().uuid(),
    /** Directory name under `projects/`. Assigned at creation and immutable. */
    slug: z.string(),
    name: z.string().trim().min(1).max(120),
    description: z.string().max(2000).default(""),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
    settings: projectSettingsSchema.default({}),
    categories: z.array(categorySchema).default([]),
    requests: z.array(requestSchema).default([]),
    variables: z.array(variableSchema).default([]),
    environments: z.array(environmentSchema).default([]),
    activeEnvironmentId: z.string().uuid().nullable().default(null),
    // ---- Slots owned by later phases -------------------------------------
    authentication: authenticationConfigSchema.nullable().default(null),
    cookies: z.array(cookieSchema).default([]),
    testCases: z.array(testCaseSchema).default([]),
    stressConfigurations: z.array(stressConfigSchema).default([])
});
export const createProjectSchema = z.object({
    name: z.string().trim().min(1, "Project name is required").max(120),
    description: z.string().max(2000).optional()
});
export const updateProjectSchema = z
    .object({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().max(2000).optional(),
    settings: projectSettingsSchema.partial().optional(),
    activeEnvironmentId: z.string().uuid().nullable().optional()
})
    .refine((value) => Object.keys(value).length > 0, {
    message: "No changes supplied"
});
export const duplicateProjectSchema = z.object({
    name: z.string().trim().min(1).max(120).optional()
});
//# sourceMappingURL=project.schema.js.map