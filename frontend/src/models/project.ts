/** Mirrors the backend project model (backend/src/models/project.model.ts). */

import type { Header } from "./request";
import type { ReportFormat } from "./report";

export interface ProjectSettings {
  defaultExpectedResponseTimeMs: number;
  requestTimeoutMs: number;
  followRedirects: boolean;
  verifyTls: boolean;
  defaultHeaders: Header[];
  defaultExportFormat: ReportFormat;
}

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

export interface Project extends Omit<ProjectSummary, "counts"> {
  schemaVersion: number;
  settings: ProjectSettings;
  categories: unknown[];
  requests: unknown[];
  variables: unknown[];
  environments: unknown[];
  activeEnvironmentId: string | null;
  authentication: unknown;
  cookies: unknown[];
  testCases: unknown[];
  stressConfigurations: unknown[];
}

export interface ProjectListResult {
  projects: ProjectSummary[];
  failed: Array<{ slug: string; reason: string }>;
}

export interface ProjectBundle {
  veyraExportVersion: number;
  exportedAt: string;
  includesSecrets: boolean;
  project: Project;
}
