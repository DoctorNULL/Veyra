import crypto from "node:crypto";
import { requestSchema } from "../schemas/request.schema.js";
import { NotFoundError } from "../utils/errors.js";
/**
 * Requests live inside `project.json`'s `requests` array rather than their
 * own files — this service reads the whole project, mutates that array, and
 * writes it back through the repository's existing atomic write, so a
 * half-written request file is never possible.
 */
export class RequestService {
    repository;
    constructor(repository) {
        this.repository = repository;
    }
    async list(projectSlug) {
        const project = await this.repository.read(projectSlug);
        return project.requests;
    }
    async get(projectSlug, requestId) {
        const project = await this.repository.read(projectSlug);
        const request = project.requests.find((r) => r.id === requestId);
        if (!request) {
            throw new NotFoundError(`Request "${requestId}" was not found`);
        }
        return request;
    }
    async create(projectSlug, input) {
        const project = await this.repository.read(projectSlug);
        const now = new Date().toISOString();
        const request = requestSchema.parse({
            ...input,
            id: crypto.randomUUID(),
            createdAt: now,
            updatedAt: now
        });
        project.requests.push(request);
        project.updatedAt = now;
        await this.repository.update(project);
        return request;
    }
    async update(projectSlug, requestId, input) {
        const project = await this.repository.read(projectSlug);
        const index = project.requests.findIndex((r) => r.id === requestId);
        if (index === -1) {
            throw new NotFoundError(`Request "${requestId}" was not found`);
        }
        const now = new Date().toISOString();
        // Only keys the client actually sent are present on `input` (undefined
        // fields from a partial update never overwrite existing values).
        const updated = { ...project.requests[index], ...input, updatedAt: now };
        project.requests[index] = updated;
        project.updatedAt = now;
        await this.repository.update(project);
        return updated;
    }
    async delete(projectSlug, requestId) {
        const project = await this.repository.read(projectSlug);
        const index = project.requests.findIndex((r) => r.id === requestId);
        if (index === -1) {
            throw new NotFoundError(`Request "${requestId}" was not found`);
        }
        project.requests.splice(index, 1);
        project.updatedAt = new Date().toISOString();
        await this.repository.update(project);
    }
    async duplicate(projectSlug, requestId) {
        const project = await this.repository.read(projectSlug);
        const source = project.requests.find((r) => r.id === requestId);
        if (!source) {
            throw new NotFoundError(`Request "${requestId}" was not found`);
        }
        const now = new Date().toISOString();
        const duplicated = {
            ...source,
            id: crypto.randomUUID(),
            name: `${source.name} (copy)`,
            createdAt: now,
            updatedAt: now
        };
        project.requests.push(duplicated);
        project.updatedAt = now;
        await this.repository.update(project);
        return duplicated;
    }
}
//# sourceMappingURL=request.service.js.map