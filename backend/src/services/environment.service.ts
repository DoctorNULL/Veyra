import crypto from "node:crypto";
import type { CreateEnvironmentInput, Environment, UpdateEnvironmentInput } from "../models/variable.model.js";
import type { ProjectRepository } from "../repositories/project.repository.js";
import { NotFoundError } from "../utils/errors.js";

export class EnvironmentService {
  constructor(private readonly repository: ProjectRepository) {}

  async list(projectSlug: string): Promise<Environment[]> {
    const project = await this.repository.read(projectSlug);
    return project.environments;
  }

  async create(projectSlug: string, input: CreateEnvironmentInput): Promise<Environment> {
    const project = await this.repository.read(projectSlug);

    const environment: Environment = {
      id: crypto.randomUUID(),
      name: input.name,
      verifyTls: null,
      createdAt: new Date().toISOString()
    };

    project.environments.push(environment);
    project.updatedAt = new Date().toISOString();
    await this.repository.update(project);
    return environment;
  }

  /** Patches whichever fields are present — `name` and/or the TLS override. */
  async rename(projectSlug: string, environmentId: string, input: UpdateEnvironmentInput): Promise<Environment> {
    const project = await this.repository.read(projectSlug);
    const environment = project.environments.find((e) => e.id === environmentId);
    if (!environment) {
      throw new NotFoundError(`Environment "${environmentId}" was not found`);
    }

    if (input.name !== undefined) {
      environment.name = input.name;
    }
    if (input.verifyTls !== undefined) {
      environment.verifyTls = input.verifyTls;
    }
    project.updatedAt = new Date().toISOString();
    await this.repository.update(project);
    return environment;
  }

  /** Deletes the environment, its override values on every variable, and clears it if active. */
  async delete(projectSlug: string, environmentId: string): Promise<void> {
    const project = await this.repository.read(projectSlug);
    const index = project.environments.findIndex((e) => e.id === environmentId);
    if (index === -1) {
      throw new NotFoundError(`Environment "${environmentId}" was not found`);
    }

    project.environments.splice(index, 1);
    for (const variable of project.variables) {
      delete variable.environmentOverrides[environmentId];
    }
    if (project.activeEnvironmentId === environmentId) {
      project.activeEnvironmentId = null;
    }

    project.updatedAt = new Date().toISOString();
    await this.repository.update(project);
  }
}
