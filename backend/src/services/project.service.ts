import crypto from "node:crypto";
import type {
  CreateProjectInput,
  DuplicateProjectInput,
  Project,
  ProjectSummary,
  UpdateProjectInput
} from "../models/project.model.js";
import { toProjectSummary } from "../models/project.model.js";
import type { ProjectRepository } from "../repositories/project.repository.js";
import type { StressRunRepository } from "../repositories/stressRun.repository.js";
import type { TestRunRepository } from "../repositories/testRun.repository.js";
import type { ReportService } from "../reporting/report.service.js";
import { PROJECT_SCHEMA_VERSION, projectSchema } from "../schemas/project.schema.js";
import {
  BUNDLE_VERSION,
  projectBundleSchema,
  type ProjectBundle
} from "../schemas/projectBundle.schema.js";
import { ValidationError } from "../utils/errors.js";
import { redactSecrets } from "../utils/redactSecrets.js";
import { slugify, uniqueSlug } from "../utils/slug.js";

export interface ListProjectsResult {
  projects: ProjectSummary[];
  /** Directories that could not be loaded, surfaced rather than hidden. */
  failed: Array<{ slug: string; reason: string }>;
}

export class ProjectService {
  constructor(
    private readonly repository: ProjectRepository,
    private readonly testRunRepository?: TestRunRepository,
    private readonly stressRunRepository?: StressRunRepository,
    private readonly reportService?: ReportService,
    /** The "Global" TLS-verification default (config.security.verifyTlsDefault) new projects
     *  are seeded with (Phase 12) — see services/tlsResolution.ts. */
    private readonly verifyTlsDefault: boolean = true
  ) {}

  async list(): Promise<ListProjectsResult> {
    const { projects, failed } = await this.repository.readAll();
    const summaries = projects
      .map(toProjectSummary)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    return { projects: summaries, failed };
  }

  async get(slug: string): Promise<Project> {
    return this.repository.read(slug);
  }

  async create(input: CreateProjectInput): Promise<Project> {
    const slug = await this.allocateSlug(input.name);
    const now = new Date().toISOString();

    const project = projectSchema.parse({
      schemaVersion: PROJECT_SCHEMA_VERSION,
      id: crypto.randomUUID(),
      slug,
      name: input.name,
      description: input.description ?? "",
      createdAt: now,
      updatedAt: now,
      settings: { verifyTls: this.verifyTlsDefault }
    } satisfies Record<string, unknown>);

    return this.repository.create(project);
  }

  /**
   * Apply a partial update. The directory slug is deliberately not derived
   * from the new name: renaming is a single atomic JSON write with no
   * filesystem move, so a rename can never leave a half-moved project.
   */
  async update(slug: string, input: UpdateProjectInput): Promise<Project> {
    const existing = await this.repository.read(slug);

    if (
      input.activeEnvironmentId !== undefined &&
      input.activeEnvironmentId !== null &&
      !existing.environments.some((env) => env.id === input.activeEnvironmentId)
    ) {
      throw new ValidationError(`Environment "${input.activeEnvironmentId}" was not found`);
    }

    const updated: Project = {
      ...existing,
      name: input.name ?? existing.name,
      description: input.description ?? existing.description,
      settings: input.settings ? { ...existing.settings, ...input.settings } : existing.settings,
      // Explicit `null` clears the active environment; `undefined` (omitted) leaves it untouched.
      activeEnvironmentId:
        input.activeEnvironmentId !== undefined ? input.activeEnvironmentId : existing.activeEnvironmentId,
      updatedAt: new Date().toISOString()
    };

    return this.repository.update(updated);
  }

  async delete(slug: string): Promise<void> {
    await this.repository.delete(slug);
    this.testRunRepository?.purgeForProject(slug);
    this.stressRunRepository?.purgeForProject(slug);
    await this.reportService?.purgeForProject(slug);
  }

  async duplicate(slug: string, input: DuplicateProjectInput): Promise<Project> {
    const source = await this.repository.read(slug);
    const name = input.name?.trim() || `${source.name} (copy)`;
    const newSlug = await this.allocateSlug(name);
    const now = new Date().toISOString();

    // Copy the whole directory first so files owned by later phases come
    // along, then overwrite the container with fresh identity fields.
    await this.repository.copyDirectory(slug, newSlug);

    const duplicated: Project = {
      ...source,
      id: crypto.randomUUID(),
      slug: newSlug,
      name,
      createdAt: now,
      updatedAt: now
    };

    return this.repository.update(duplicated);
  }

  /** Build a portable bundle. Secrets are stripped unless explicitly requested. */
  async export(slug: string, includeSecrets: boolean): Promise<ProjectBundle> {
    const project = await this.repository.read(slug);

    return {
      veyraExportVersion: BUNDLE_VERSION,
      exportedAt: new Date().toISOString(),
      includesSecrets: includeSecrets,
      project: includeSecrets ? project : redactSecrets(project)
    };
  }

  /** Validate and store an imported bundle as a brand new project. */
  async import(rawBundle: unknown, nameOverride?: string): Promise<Project> {
    const parsed = projectBundleSchema.safeParse(rawBundle);
    if (!parsed.success) {
      throw new ValidationError(
        `Not a valid Veyra project export: ${parsed.error.issues[0]?.message ?? "unknown error"}`
      );
    }

    const incoming = parsed.data.project;
    const name = nameOverride?.trim() || incoming.name;
    const slug = await this.allocateSlug(name);
    const now = new Date().toISOString();

    const project: Project = {
      ...incoming,
      id: crypto.randomUUID(),
      slug,
      name,
      createdAt: now,
      updatedAt: now
    };

    return this.repository.create(project);
  }

  /** Reserve a slug for `name` that does not collide with an existing project. */
  private async allocateSlug(name: string): Promise<string> {
    const taken = new Set(await this.repository.listSlugs());
    return uniqueSlug(slugify(name), taken);
  }
}
