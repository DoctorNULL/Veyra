import crypto from "node:crypto";
import type { CreateRequestInput, Request, UpdateRequestInput } from "../models/request.model.js";
import type { ProjectRepository } from "../repositories/project.repository.js";
import { requestSchema } from "../schemas/request.schema.js";
import { NotFoundError } from "../utils/errors.js";

/**
 * Requests live inside `project.json`'s `requests` array rather than their
 * own files — this service reads the whole project, mutates that array, and
 * writes it back through the repository's existing atomic write, so a
 * half-written request file is never possible.
 */
export class RequestService {
  constructor(private readonly repository: ProjectRepository) {}

  async list(projectSlug: string): Promise<Request[]> {
    const project = await this.repository.read(projectSlug);
    return project.requests;
  }

  async get(projectSlug: string, requestId: string): Promise<Request> {
    const project = await this.repository.read(projectSlug);
    const request = project.requests.find((r) => r.id === requestId);
    if (!request) {
      throw new NotFoundError(`Request "${requestId}" was not found`);
    }
    return request;
  }

  async create(projectSlug: string, input: CreateRequestInput): Promise<Request> {
    const project = await this.repository.read(projectSlug);
    const now = new Date().toISOString();

    const request = requestSchema.parse({
      ...input,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now
    } satisfies Record<string, unknown>);

    project.requests.push(request);
    project.updatedAt = now;
    await this.repository.update(project);
    return request;
  }

  async update(projectSlug: string, requestId: string, input: UpdateRequestInput): Promise<Request> {
    const project = await this.repository.read(projectSlug);
    const index = project.requests.findIndex((r) => r.id === requestId);
    if (index === -1) {
      throw new NotFoundError(`Request "${requestId}" was not found`);
    }

    const now = new Date().toISOString();
    // Only keys the client actually sent are present on `input` (undefined
    // fields from a partial update never overwrite existing values).
    const updated: Request = { ...project.requests[index], ...input, updatedAt: now };

    project.requests[index] = updated;
    project.updatedAt = now;
    await this.repository.update(project);
    return updated;
  }

  async delete(projectSlug: string, requestId: string): Promise<void> {
    const project = await this.repository.read(projectSlug);
    const index = project.requests.findIndex((r) => r.id === requestId);
    if (index === -1) {
      throw new NotFoundError(`Request "${requestId}" was not found`);
    }

    project.requests.splice(index, 1);
    project.updatedAt = new Date().toISOString();
    await this.repository.update(project);
  }

  async duplicate(projectSlug: string, requestId: string): Promise<Request> {
    const project = await this.repository.read(projectSlug);
    const source = project.requests.find((r) => r.id === requestId);
    if (!source) {
      throw new NotFoundError(`Request "${requestId}" was not found`);
    }

    const now = new Date().toISOString();
    const duplicated: Request = {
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
