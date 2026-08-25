import crypto from "node:crypto";
import type { CreateVariableInput, UpdateVariableInput, Variable } from "../models/variable.model.js";
import type { ProjectRepository } from "../repositories/project.repository.js";
import { variableSchema } from "../schemas/variable.schema.js";
import { NotFoundError } from "../utils/errors.js";

export class VariableService {
  constructor(private readonly repository: ProjectRepository) {}

  async list(projectSlug: string): Promise<Variable[]> {
    const project = await this.repository.read(projectSlug);
    return project.variables;
  }

  async create(projectSlug: string, input: CreateVariableInput): Promise<Variable> {
    const project = await this.repository.read(projectSlug);
    const now = new Date().toISOString();

    const variable = variableSchema.parse({
      ...input,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now
    } satisfies Record<string, unknown>);

    project.variables.push(variable);
    project.updatedAt = now;
    await this.repository.update(project);
    return variable;
  }

  async update(projectSlug: string, variableId: string, input: UpdateVariableInput): Promise<Variable> {
    const project = await this.repository.read(projectSlug);
    const index = project.variables.findIndex((v) => v.id === variableId);
    if (index === -1) {
      throw new NotFoundError(`Variable "${variableId}" was not found`);
    }

    const now = new Date().toISOString();
    const updated: Variable = { ...project.variables[index], ...input, updatedAt: now };

    project.variables[index] = updated;
    project.updatedAt = now;
    await this.repository.update(project);
    return updated;
  }

  async delete(projectSlug: string, variableId: string): Promise<void> {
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
  async upsertByName(projectSlug: string, name: string, value: string): Promise<Variable> {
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
    } satisfies Record<string, unknown>);

    project.variables.push(created);
    project.updatedAt = now;
    await this.repository.update(project);
    return created;
  }
}
