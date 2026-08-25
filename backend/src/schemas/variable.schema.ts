import { z } from "zod";

/**
 * Spec Sections 14–16: a variable is either a static pool of values (one
 * picked at random per use) or a random generator — the same `$NAME$`
 * reference syntax covers both, so they share one entity rather than being
 * modeled as separate concepts.
 */

export const randomGeneratorSchema = z.enum([
  "integer",
  "float",
  "string",
  "uuid",
  "email",
  "username",
  "boolean",
  "date",
  "phone",
  "ip"
]);

export const randomConfigSchema = z.object({
  min: z.number().optional(),
  max: z.number().optional(),
  decimals: z.number().int().min(0).max(10).optional(),
  length: z.number().int().positive().max(500).optional()
});

export const variableSourceSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("list"), values: z.array(z.string()).default([]) }),
  z.object({
    type: z.literal("random"),
    generator: randomGeneratorSchema,
    config: randomConfigSchema.default({})
  })
]);

export const variableSchema = z.object({
  id: z.string().uuid(),
  name: z
    .string()
    .trim()
    .min(1, "Variable name is required")
    .max(100)
    .regex(/^[A-Za-z_][A-Za-z0-9_]*$/, "Variable name must start with a letter or underscore and contain only letters, numbers, and underscores"),
  source: variableSourceSchema,
  /** Per-environment value pools, checked before falling back to `source` (spec Section 15). */
  environmentOverrides: z.record(z.string(), z.array(z.string())).default({}),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime()
});

export type Variable = z.infer<typeof variableSchema>;
export type VariableSource = z.infer<typeof variableSourceSchema>;

const variableDraftSchema = variableSchema.omit({ id: true, createdAt: true, updatedAt: true });

export const createVariableSchema = variableDraftSchema;

export const updateVariableSchema = variableDraftSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: "No changes supplied" }
);

export const environmentSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1, "Environment name is required").max(100),
  /**
   * TLS-verification override for this environment (Phase 12). `null` means
   * "inherit the project's setting" — see services/tlsResolution.ts for the
   * full request > environment > project precedence.
   */
  verifyTls: z.boolean().nullable().default(null),
  createdAt: z.string().datetime()
});

export type Environment = z.infer<typeof environmentSchema>;

export const createEnvironmentSchema = z.object({
  name: z.string().trim().min(1, "Environment name is required").max(100)
});

export const updateEnvironmentSchema = z
  .object({
    name: z.string().trim().min(1, "Environment name is required").max(100).optional(),
    verifyTls: z.boolean().nullable().optional()
  })
  .refine((value) => Object.keys(value).length > 0, { message: "No changes supplied" });
