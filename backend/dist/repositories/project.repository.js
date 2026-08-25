import fs from "node:fs/promises";
import path from "node:path";
import { projectSchema } from "../schemas/project.schema.js";
import { atomicWriteJson } from "../utils/atomicWrite.js";
import { ConflictError, NotFoundError, ValidationError } from "../utils/errors.js";
import { isValidSlug, resolveChildDir } from "../utils/slug.js";
const PROJECT_FILE = "project.json";
/**
 * Owns every filesystem operation for projects. Each project lives in
 * `projects/<slug>/`, with `project.json` holding the container. Later phases
 * add their own files alongside it inside the same directory.
 */
export class ProjectRepository {
    projectsDir;
    constructor(projectsDir) {
        this.projectsDir = projectsDir;
    }
    projectDir(slug) {
        return resolveChildDir(this.projectsDir, slug);
    }
    projectFile(slug) {
        return path.join(this.projectDir(slug), PROJECT_FILE);
    }
    async ensureStorage() {
        await fs.mkdir(this.projectsDir, { recursive: true });
    }
    /** Slugs of every readable project directory, sorted alphabetically. */
    async listSlugs() {
        await this.ensureStorage();
        const entries = await fs.readdir(this.projectsDir, { withFileTypes: true });
        return entries
            .filter((entry) => entry.isDirectory() && isValidSlug(entry.name))
            .map((entry) => entry.name)
            .sort((a, b) => a.localeCompare(b));
    }
    async exists(slug) {
        try {
            await fs.access(this.projectFile(slug));
            return true;
        }
        catch {
            return false;
        }
    }
    async read(slug) {
        const file = this.projectFile(slug);
        let raw;
        try {
            raw = await fs.readFile(file, "utf-8");
        }
        catch {
            throw new NotFoundError(`Project "${slug}" was not found`);
        }
        let parsed;
        try {
            parsed = JSON.parse(raw);
        }
        catch {
            throw new ValidationError(`Project "${slug}" has a corrupted project.json`);
        }
        const result = projectSchema.safeParse(parsed);
        if (!result.success) {
            throw new ValidationError(`Project "${slug}" has an invalid project.json: ${result.error.issues[0]?.message ?? "unknown error"}`);
        }
        // The directory is the source of truth for identity — a project.json
        // copied in by hand with a stale slug still resolves correctly.
        return { ...result.data, slug };
    }
    /**
     * Read every project, skipping any that fail to load. One hand-edited or
     * half-copied project directory must not break the Projects page.
     */
    async readAll() {
        const slugs = await this.listSlugs();
        const projects = [];
        const failed = [];
        for (const slug of slugs) {
            try {
                projects.push(await this.read(slug));
            }
            catch (error) {
                failed.push({ slug, reason: error instanceof Error ? error.message : "Unknown error" });
            }
        }
        return { projects, failed };
    }
    /** Create the project directory and write its container. Fails if it exists. */
    async create(project) {
        const directory = this.projectDir(project.slug);
        try {
            await fs.mkdir(directory, { recursive: false });
        }
        catch (error) {
            if (error.code === "EEXIST") {
                throw new ConflictError(`A project directory named "${project.slug}" already exists`);
            }
            throw error;
        }
        await atomicWriteJson(path.join(directory, PROJECT_FILE), project);
        return project;
    }
    /** Overwrite an existing project's container atomically. */
    async update(project) {
        if (!(await this.exists(project.slug))) {
            throw new NotFoundError(`Project "${project.slug}" was not found`);
        }
        await atomicWriteJson(this.projectFile(project.slug), project);
        return project;
    }
    /** Recursively remove a project directory. */
    async delete(slug) {
        // projectDir() validates the slug, so this cannot escape projects/.
        const directory = this.projectDir(slug);
        if (!(await this.exists(slug))) {
            throw new NotFoundError(`Project "${slug}" was not found`);
        }
        await fs.rm(directory, { recursive: true, force: true });
    }
    /**
     * Copy a project directory wholesale, so files written by later phases are
     * carried over without this repository needing to know about them.
     */
    async copyDirectory(fromSlug, toSlug) {
        const source = this.projectDir(fromSlug);
        const destination = this.projectDir(toSlug);
        await fs.cp(source, destination, { recursive: true, errorOnExist: true, force: false });
    }
}
//# sourceMappingURL=project.repository.js.map