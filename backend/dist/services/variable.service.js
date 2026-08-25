import crypto from "node:crypto";
import { variableSchema } from "../schemas/variable.schema.js";
import { NotFoundError } from "../utils/errors.js";
export class VariableService {
    repository;
    constructor(repository) {
        this.repository = repository;
    }
    async list(projectSlug) {
        const project = await this.repository.read(projectSlug);
        return project.variables;
    }
    async create(projectSlug, input) {
        const project = await this.repository.read(projectSlug);
        const now = new Date().toISOString();
        const variable = variableSchema.parse({
            ...input,
            id: crypto.randomUUID(),
            createdAt: now,
            updatedAt: now
        });
        project.variables.push(variable);
        project.updatedAt = now;
        await this.repository.update(project);
        return variable;
    }
    async update(projectSlug, variableId, input) {
        const project = await this.repository.read(projectSlug);
        const index = project.variables.findIndex((v) => v.id === variableId);
        if (index === -1) {
            throw new NotFoundError(`Variable "${variableId}" was not found`);
        }
        const now = new Date().toISOString();
        const updated = { ...project.variables[index], ...input, updatedAt: now };
        project.variables[index] = updated;
        project.updatedAt = now;
        await this.repository.update(project);
        return updated;
    }
    async delete(projectSlug, variableId) {
        const project = await this.repository.read(projectSlug);
        const index = project.variables.findIndex((v) => v.id === variableId);
        if (index === -1) {
            throw new NotFoundError(`Variable "${variableId}" was not found`);
        }
        project.variables.splice(index, 1);
        project.updatedAt = new Date().toISOString();
        await this.repository.update(project);
    }
    /**
     * Creates or overwrites a variable's value pool by name — the mechanism
     * behind response extraction (spec Section 17) and, in Phase 5, token
     * capture from a login/refresh response. A single extracted value becomes
     * a one-element pool so it resolves identically to any other variable.
     */
    async upsertByName(projectSlug, name, value) {
        const project = await this.repository.read(projectSlug);
        const now = new Date().toISOString();
        const existing = project.variables.find((v) => v.name === name);
        if (existing) {
            existing.source = { type: "list", values: [value] };
            existing.updatedAt = now;
            project.updatedAt = now;
            await this.repository.update(project);
            return existing;
        }
        const created = variableSchema.parse({
            id: crypto.randomUUID(),
            name,
            source: { type: "list", values: [value] },
            environmentOverrides: {},
            createdAt: now,
            updatedAt: now
        });
        project.variables.push(created);
        project.updatedAt = now;
        await this.repository.update(project);
        return created;
    }
}
//# sourceMappingURL=variable.service.js.map