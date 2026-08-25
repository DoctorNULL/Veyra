import crypto from "node:crypto";
import { toProjectSummary } from "../models/project.model.js";
import { PROJECT_SCHEMA_VERSION, projectSchema } from "../schemas/project.schema.js";
import { BUNDLE_VERSION, projectBundleSchema } from "../schemas/projectBundle.schema.js";
import { ValidationError } from "../utils/errors.js";
import { redactSecrets } from "../utils/redactSecrets.js";
import { slugify, uniqueSlug } from "../utils/slug.js";
export class ProjectService {
    repository;
    testRunRepository;
    stressRunRepository;
    reportService;
    verifyTlsDefault;
    constructor(repository, testRunRepository, stressRunRepository, reportService, 
    /** The "Global" TLS-verification default (config.security.verifyTlsDefault) new projects
     *  are seeded with (Phase 12) — see services/tlsResolution.ts. */
    verifyTlsDefault = true) {
        this.repository = repository;
        this.testRunRepository = testRunRepository;
        this.stressRunRepository = stressRunRepository;
        this.reportService = reportService;
        this.verifyTlsDefault = verifyTlsDefault;
    }
    async list() {
        const { projects, failed } = await this.repository.readAll();
        const summaries = projects
            .map(toProjectSummary)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        return { projects: summaries, failed };
    }
    async get(slug) {
        return this.repository.read(slug);
    }
    async create(input) {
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
        });
        return this.repository.create(project);
    }
    /**
     * Apply a partial update. The directory slug is deliberately not derived
     * from the new name: renaming is a single atomic JSON write with no
     * filesystem move, so a rename can never leave a half-moved project.
     */
    async update(slug, input) {
        const existing = await this.repository.read(slug);
        if (input.activeEnvironmentId !== undefined &&
            input.activeEnvironmentId !== null &&
            !existing.environments.some((env) => env.id === input.activeEnvironmentId)) {
            throw new ValidationError(`Environment "${input.activeEnvironmentId}" was not found`);
        }
        const updated = {
            ...existing,
            name: input.name ?? existing.name,
            description: input.description ?? existing.description,
            settings: input.settings ? { ...existing.settings, ...input.settings } : existing.settings,
            // Explicit `null` clears the active environment; `undefined` (omitted) leaves it untouched.
            activeEnvironmentId: input.activeEnvironmentId !== undefined ? input.activeEnvironmentId : existing.activeEnvironmentId,
            updatedAt: new Date().toISOString()
        };
        return this.repository.update(updated);
    }
    async delete(slug) {
        await this.repository.delete(slug);
        this.testRunRepository?.purgeForProject(slug);
        this.stressRunRepository?.purgeForProject(slug);
        await this.reportService?.purgeForProject(slug);
    }
    async duplicate(slug, input) {
        const source = await this.repository.read(slug);
        const name = input.name?.trim() || `${source.name} (copy)`;
        const newSlug = await this.allocateSlug(name);
        const now = new Date().toISOString();
        // Copy the whole directory first so files owned by later phases come
        // along, then overwrite the container with fresh identity fields.
        await this.repository.copyDirectory(slug, newSlug);
        const duplicated = {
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
    async export(slug, includeSecrets) {
        const project = await this.repository.read(slug);
        return {
            veyraExportVersion: BUNDLE_VERSION,
            exportedAt: new Date().toISOString(),
            includesSecrets: includeSecrets,
            project: includeSecrets ? project : redactSecrets(project)
        };
    }
    /** Validate and store an imported bundle as a brand new project. */
    async import(rawBundle, nameOverride) {
        const parsed = projectBundleSchema.safeParse(rawBundle);
        if (!parsed.success) {
            throw new ValidationError(`Not a valid Veyra project export: ${parsed.error.issues[0]?.message ?? "unknown error"}`);
        }
        const incoming = parsed.data.project;
        const name = nameOverride?.trim() || incoming.name;
        const slug = await this.allocateSlug(name);
        const now = new Date().toISOString();
        const project = {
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
    async allocateSlug(name) {
        const taken = new Set(await this.repository.listSlugs());
        return uniqueSlug(slugify(name), taken);
    }
}
//# sourceMappingURL=project.service.js.map