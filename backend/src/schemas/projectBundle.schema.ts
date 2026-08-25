import { z } from "zod";
import { projectSchema } from "./project.schema.js";

/** Version of the export envelope itself, independent of the project schema. */
export const BUNDLE_VERSION = 1;

/**
 * The portable `.veyra.json` file produced by export and consumed by import
 * (spec Section 53).
 */
export const projectBundleSchema = z.object({
  veyraExportVersion: z.literal(BUNDLE_VERSION),
  exportedAt: z.string().datetime(),
  /** Whether the producer chose to include credentials in this bundle. */
  includesSecrets: z.boolean(),
  project: projectSchema
});

export type ProjectBundle = z.infer<typeof projectBundleSchema>;

export const importProjectSchema = z.object({
  bundle: z.unknown(),
  /** Optional override so an import can avoid clashing with an existing name. */
  name: z.string().trim().min(1).max(120).optional()
});
