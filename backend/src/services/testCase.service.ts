import crypto from "node:crypto";
import type { CreateTestCaseInput, TestCase, UpdateTestCaseInput } from "../models/testCase.model.js";
import type { ProjectRepository } from "../repositories/project.repository.js";
import { testCaseSchema } from "../schemas/testCase.schema.js";
import { generateTestCases } from "../testing/testGenerator.js";
import { NotFoundError, ValidationError } from "../utils/errors.js";

export class TestCaseService {
  constructor(private readonly repository: ProjectRepository) {}

  async list(projectSlug: string, requestId?: string): Promise<TestCase[]> {
    const project = await this.repository.read(projectSlug);
    return requestId ? project.testCases.filter((testCase) => testCase.requestId === requestId) : project.testCases;
  }

  async create(projectSlug: string, input: CreateTestCaseInput): Promise<TestCase> {
    const project = await this.repository.read(projectSlug);
    if (!project.requests.some((request) => request.id === input.requestId)) {
      throw new ValidationError(`Request "${input.requestId}" was not found`);
    }

    const now = new Date().toISOString();
    const testCase = testCaseSchema.parse({
      ...input,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now
    } satisfies Record<string, unknown>);

    project.testCases.push(testCase);
    project.updatedAt = now;
    await this.repository.update(project);
    return testCase;
  }

  /**
   * Infers a default set of test cases from the request's valid response
   * example (spec Section 27). Calling this more than once for the same
   * request creates additional generated cases rather than replacing prior
   * ones — no dedup/regeneration logic; stale generated cases are deleted
   * like any other test case.
   */
  async generateForRequest(
    projectSlug: string,
    requestId: string,
    strategies?: Array<"baseline" | "removed_fields" | "added_fields" | "overflow_payload">
  ): Promise<TestCase[]> {
    const project = await this.repository.read(projectSlug);
    const request = project.requests.find((r) => r.id === requestId);
    if (!request) {
      throw new NotFoundError(`Request "${requestId}" was not found`);
    }

    const now = new Date().toISOString();
    const created = generateTestCases(request, { strategies }).map((draft) =>
      testCaseSchema.parse({
        ...draft,
        id: crypto.randomUUID(),
        createdAt: now,
        updatedAt: now
      } satisfies Record<string, unknown>)
    );

    if (created.length === 0) {
      return [];
    }

    project.testCases.push(...created);
    project.updatedAt = now;
    await this.repository.update(project);
    return created;
  }

  async update(projectSlug: string, testCaseId: string, input: UpdateTestCaseInput): Promise<TestCase> {
    const project = await this.repository.read(projectSlug);
    const index = project.testCases.findIndex((t) => t.id === testCaseId);
    if (index === -1) {
      throw new NotFoundError(`Test case "${testCaseId}" was not found`);
    }

    if (input.requestId && !project.requests.some((request) => request.id === input.requestId)) {
      throw new ValidationError(`Request "${input.requestId}" was not found`);
    }

    const now = new Date().toISOString();
    const updated: TestCase = { ...project.testCases[index], ...input, updatedAt: now };

    project.testCases[index] = updated;
    project.updatedAt = now;
    await this.repository.update(project);
    return updated;
  }

  async delete(projectSlug: string, testCaseId: string): Promise<void> {
    const project = await this.repository.read(projectSlug);
    const index = project.testCases.findIndex((t) => t.id === testCaseId);
    if (index === -1) {
      throw new NotFoundError(`Test case "${testCaseId}" was not found`);
    }

    project.testCases.splice(index, 1);
    project.updatedAt = new Date().toISOString();
    await this.repository.update(project);
  }

  async clear(
    projectSlug: string,
    filter?: { requestId?: string; categoryId?: string }
  ): Promise<{ deletedCount: number }> {
    const project = await this.repository.read(projectSlug);
    const initialCount = project.testCases.length;

    if (filter?.requestId) {
      project.testCases = project.testCases.filter((t) => t.requestId !== filter.requestId);
    } else if (filter?.categoryId) {
      if (filter.categoryId === "uncategorized") {
        const uncategorizedReqIds = new Set(
          project.requests.filter((r) => !r.categoryId).map((r) => r.id)
        );
        project.testCases = project.testCases.filter((t) => !uncategorizedReqIds.has(t.requestId));
      } else {
        const categoryIds = new Set<string>([filter.categoryId]);
        let added = true;
        while (added) {
          added = false;
          for (const cat of project.categories) {
            if (cat.parentId && categoryIds.has(cat.parentId) && !categoryIds.has(cat.id)) {
              categoryIds.add(cat.id);
              added = true;
            }
          }
        }
        const categoryReqIds = new Set(
          project.requests.filter((r) => r.categoryId && categoryIds.has(r.categoryId)).map((r) => r.id)
        );
        project.testCases = project.testCases.filter((t) => !categoryReqIds.has(t.requestId));
      }
    } else {
      project.testCases = [];
    }

    const deletedCount = initialCount - project.testCases.length;
    project.updatedAt = new Date().toISOString();
    await this.repository.update(project);
    return { deletedCount };
  }
}

