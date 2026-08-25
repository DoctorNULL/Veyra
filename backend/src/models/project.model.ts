import type { z } from "zod";
import type {
  createProjectSchema,
  duplicateProjectSchema,
  projectSchema,
  projectSettingsSchema,
  updateProjectSchema
} from "../schemas/project.schema.js";

export type Project = z.infer<typeof projectSchema>;
export type ProjectSettings = z.infer<typeof projectSettingsSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type DuplicateProjectInput = z.infer<typeof duplicateProjectSchema>;

/**
 * Lightweight view returned by the list endpoint, so the Projects page does
 * not have to load every project in full just to render cards.
 */
export interface ProjectSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  counts: {
    requests: number;
    variables: number;
    environments: number;
    testCases: number;
    stressConfigurations: number;
  };
}

export function toProjectSummary(project: Project): ProjectSummary {
  return {
    id: project.id,
    slug: project.slug,
    name: project.name,
    description: project.description,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    counts: {
      requests: project.requests.length,
      variables: project.variables.length,
      environments: project.environments.length,
      testCases: project.testCases.length,
      stressConfigurations: project.stressConfigurations.length
    }
  };
}
