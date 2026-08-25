import { z } from "zod";

/**
 * Building blocks shared between project-level defaults (Phase 2) and
 * request-level definitions (Phase 3), so a header or param looks and
 * behaves the same wherever it appears.
 */

// Row ids are stable React/array keys, not entity identity — unlike
// project.id or request.id they carry no uniqueness guarantee across the
// system, so a generic id (the frontend assigns e.g. `local-<ts>-<n>` to a
// row before it is ever saved) is intentionally accepted rather than
// requiring UUID format.
const rowId = z.string().trim().min(1).max(100);

export const headerSchema = z.object({
  id: rowId,
  name: z.string().trim().min(1).max(200),
  value: z.string().max(4000),
  enabled: z.boolean().default(true)
});

export const queryParamSchema = z.object({
  id: rowId,
  name: z.string().trim().min(1).max(200),
  value: z.string().max(4000),
  enabled: z.boolean().default(true),
  required: z.boolean().default(false),
  type: z.enum(["string", "number", "boolean", "array"]).default("string")
});

export const pathParamSchema = z.object({
  id: rowId,
  /** Matches a `{name}` placeholder in the request's route. */
  name: z.string().trim().min(1).max(200),
  value: z.string().max(4000)
});

export type Header = z.infer<typeof headerSchema>;
export type QueryParam = z.infer<typeof queryParamSchema>;
export type PathParam = z.infer<typeof pathParamSchema>;
