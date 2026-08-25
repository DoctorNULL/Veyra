import crypto from "node:crypto";
import type { CreateStressConfigInput, StressConfig, UpdateStressConfigInput } from "../models/stressTest.model.js";
import type { ProjectRepository } from "../repositories/project.repository.js";
import { stressConfigSchema } from "../schemas/stressTest.schema.js";
import { NotFoundError, ValidationError } from "../utils/errors.js";

export class StressConfigService {
  constructor(private readonly repository: ProjectRepository) {}

  async list(projectSlug: string, requestId?: string): Promise<StressConfig[]> {
    const project = await this.repository.read(projectSlug);
    return requestId
      ? project.stressConfigurations.filter((config) => config.requestId === requestId)
      : project.stressConfigurations;
  }

  async get(projectSlug: string, stressConfigId: string): Promise<StressConfig> {
    const project = await this.repository.read(projectSlug);
    const config = project.stressConfigurations.find((c) => c.id === stressConfigId);
    if (!config) {
      throw new NotFoundError(`Stress config "${stressConfigId}" was not found`);
    }
    return config;
  }

  async create(projectSlug: string, input: CreateStressConfigInput): Promise<StressConfig> {
    const project = await this.repository.read(projectSlug);
    if (!project.requests.some((request) => request.id === input.requestId)) {
      throw new ValidationError(`Request "${input.requestId}" was not found`);
    }

    const now = new Date().toISOString();
    const config = stressConfigSchema.parse({
      ...input,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now
    } satisfies Record<string, unknown>);

    project.stressConfigurations.push(config);
    project.updatedAt = now;
    await this.repository.update(project);
    return config;
  }

  async update(projectSlug: string, stressConfigId: string, input: UpdateStressConfigInput): Promise<StressConfig> {
    const project = await this.repository.read(projectSlug);
    const index = project.stressConfigurations.findIndex((c) => c.id === stressConfigId);
    if (index === -1) {
      throw new NotFoundError(`Stress config "${stressConfigId}" was not found`);
    }

    if (input.requestId && !project.requests.some((request) => request.id === input.requestId)) {
      throw new ValidationError(`Request "${input.requestId}" was not found`);
    }

    const now = new Date().toISOString();
    const updated: StressConfig = { ...project.stressConfigurations[index], ...input, updatedAt: now };

    project.stressConfigurations[index] = updated;
    project.updatedAt = now;
    await this.repository.update(project);
    return updated;
  }

  async delete(projectSlug: string, stressConfigId: string): Promise<void> {
    const project = await this.repository.read(projectSlug);
    const index = project.stressConfigurations.findIndex((c) => c.id === stressConfigId);
    if (index === -1) {
      throw new NotFoundError(`Stress config "${stressConfigId}" was not found`);
    }

    project.stressConfigurations.splice(index, 1);
    project.updatedAt = new Date().toISOString();
    await this.repository.update(project);
  }
}
