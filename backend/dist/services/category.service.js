import crypto from "node:crypto";
import { NotFoundError } from "../utils/errors.js";
export class CategoryService {
    repository;
    testRunRepository;
    constructor(repository, testRunRepository) {
        this.repository = repository;
        this.testRunRepository = testRunRepository;
    }
    async list(projectSlug) {
        const project = await this.repository.read(projectSlug);
        // Sort by order ascending, then createdAt ascending
        return [...project.categories].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    }
    async get(projectSlug, categoryId) {
        const project = await this.repository.read(projectSlug);
        const category = project.categories.find((c) => c.id === categoryId);
        if (!category) {
            throw new NotFoundError(`Category "${categoryId}" was not found`);
        }
        return category;
    }
    async create(projectSlug, input) {
        const project = await this.repository.read(projectSlug);
        // If parentId is specified, ensure parent exists and belongs to this project
        if (input.parentId) {
            const parent = project.categories.find((c) => c.id === input.parentId);
            if (!parent) {
                throw new NotFoundError(`Parent category "${input.parentId}" was not found`);
            }
        }
        const now = new Date().toISOString();
        const maxOrder = project.categories.reduce((max, c) => Math.max(max, c.order ?? 0), -1);
        const category = {
            id: crypto.randomUUID(),
            name: input.name,
            description: input.description ?? "",
            parentId: input.parentId ?? null,
            order: input.order !== undefined ? input.order : maxOrder + 1,
            tags: input.tags ?? [],
            createdAt: now,
            updatedAt: now
        };
        project.categories.push(category);
        project.updatedAt = now;
        await this.repository.update(project);
        return category;
    }
    async rename(projectSlug, categoryId, input) {
        return this.update(projectSlug, categoryId, input);
    }
    async update(projectSlug, categoryId, input) {
        const project = await this.repository.read(projectSlug);
        const category = project.categories.find((c) => c.id === categoryId);
        if (!category) {
            throw new NotFoundError(`Category "${categoryId}" was not found`);
        }
        if (input.parentId !== undefined) {
            if (input.parentId === categoryId) {
                throw new Error("A category cannot be its own parent");
            }
            if (input.parentId !== null) {
                const parent = project.categories.find((c) => c.id === input.parentId);
                if (!parent) {
                    throw new NotFoundError(`Parent category "${input.parentId}" was not found`);
                }
                // Check for cyclic nesting
                let curr = parent;
                while (curr) {
                    if (curr.id === categoryId) {
                        throw new Error("Cyclic category nesting is not allowed");
                    }
                    curr = curr.parentId ? project.categories.find((c) => c.id === curr.parentId) : undefined;
                }
            }
            category.parentId = input.parentId;
        }
        if (input.name !== undefined) {
            category.name = input.name;
        }
        if (input.description !== undefined) {
            category.description = input.description;
        }
        if (input.order !== undefined) {
            category.order = input.order;
        }
        if (input.tags !== undefined) {
            category.tags = input.tags;
        }
        const now = new Date().toISOString();
        category.updatedAt = now;
        project.updatedAt = now;
        await this.repository.update(project);
        return category;
    }
    /** Deletes the category, reparents any child categories to parentId, and un-categorizes requests. */
    async delete(projectSlug, categoryId) {
        const project = await this.repository.read(projectSlug);
        const index = project.categories.findIndex((c) => c.id === categoryId);
        if (index === -1) {
            throw new NotFoundError(`Category "${categoryId}" was not found`);
        }
        const targetCategory = project.categories[index];
        const parentId = targetCategory.parentId ?? null;
        project.categories.splice(index, 1);
        // Reparent child categories
        for (const cat of project.categories) {
            if (cat.parentId === categoryId) {
                cat.parentId = parentId;
            }
        }
        // Unassign requests
        for (const request of project.requests) {
            if (request.categoryId === categoryId) {
                request.categoryId = null;
            }
        }
        project.updatedAt = new Date().toISOString();
        await this.repository.update(project);
    }
    /** Duplicates a category and optionally duplicates its associated requests and test cases. */
    async duplicate(projectSlug, categoryId, input = { includeRequests: true }) {
        const project = await this.repository.read(projectSlug);
        const original = project.categories.find((c) => c.id === categoryId);
        if (!original) {
            throw new NotFoundError(`Category "${categoryId}" was not found`);
        }
        const now = new Date().toISOString();
        const newCategoryName = input.name?.trim() || `${original.name} (Copy)`;
        const newCategoryId = crypto.randomUUID();
        const maxOrder = project.categories.reduce((max, c) => Math.max(max, c.order ?? 0), -1);
        const duplicatedCategory = {
            id: newCategoryId,
            name: newCategoryName,
            description: original.description ?? "",
            parentId: original.parentId ?? null,
            order: maxOrder + 1,
            tags: [...(original.tags ?? [])],
            createdAt: now,
            updatedAt: now
        };
        project.categories.push(duplicatedCategory);
        let clonedRequestsCount = 0;
        if (input.includeRequests !== false) {
            const requestsToClone = project.requests.filter((r) => r.categoryId === categoryId);
            for (const req of requestsToClone) {
                const newReqId = crypto.randomUUID();
                const clonedReq = {
                    ...req,
                    id: newReqId,
                    categoryId: newCategoryId,
                    name: `${req.name} (Copy)`,
                    createdAt: now,
                    updatedAt: now
                };
                project.requests.push(clonedReq);
                clonedRequestsCount++;
                // Duplicate test cases for this request
                const testCasesToClone = project.testCases.filter((tc) => tc.requestId === req.id);
                for (const tc of testCasesToClone) {
                    const clonedTc = {
                        ...tc,
                        id: crypto.randomUUID(),
                        requestId: newReqId,
                        name: `${tc.name} (Copy)`,
                        createdAt: now,
                        updatedAt: now
                    };
                    project.testCases.push(clonedTc);
                }
            }
        }
        project.updatedAt = now;
        await this.repository.update(project);
        return { category: duplicatedCategory, clonedRequestsCount };
    }
    /** Reorders categories according to provided IDs list. */
    async reorder(projectSlug, input) {
        const project = await this.repository.read(projectSlug);
        const idMap = new Map();
        input.categoryIds.forEach((id, idx) => idMap.set(id, idx));
        for (const cat of project.categories) {
            if (idMap.has(cat.id)) {
                cat.order = idMap.get(cat.id);
            }
        }
        project.updatedAt = new Date().toISOString();
        await this.repository.update(project);
        return [...project.categories].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    }
    /** Moves/assigns a batch of requests to the specified categoryId (or null to unassign). */
    async assignRequests(projectSlug, categoryId, input) {
        const project = await this.repository.read(projectSlug);
        if (categoryId !== null) {
            const catExists = project.categories.some((c) => c.id === categoryId);
            if (!catExists) {
                throw new NotFoundError(`Category "${categoryId}" was not found`);
            }
        }
        const idSet = new Set(input.requestIds);
        let updatedCount = 0;
        for (const req of project.requests) {
            if (idSet.has(req.id)) {
                req.categoryId = categoryId;
                req.updatedAt = new Date().toISOString();
                updatedCount++;
            }
        }
        if (updatedCount > 0) {
            project.updatedAt = new Date().toISOString();
            await this.repository.update(project);
        }
        return { updatedCount };
    }
    /** Computes execution & test statistics across all categories and un-categorized requests. */
    async getCategoryStats(projectSlug) {
        const project = await this.repository.read(projectSlug);
        const statsMap = {};
        // Helper to initialize stat
        const initStat = (catId) => ({
            categoryId: catId,
            requestCount: 0,
            testCount: 0,
            lastExecution: null,
            successRate: null,
            avgResponseTimeMs: null
        });
        for (const cat of project.categories) {
            statsMap[cat.id] = initStat(cat.id);
        }
        statsMap["uncategorized"] = initStat("uncategorized");
        // Tally requests
        const requestCategoryMap = new Map();
        for (const req of project.requests) {
            const catKey = req.categoryId && statsMap[req.categoryId] ? req.categoryId : "uncategorized";
            requestCategoryMap.set(req.id, catKey);
            statsMap[catKey].requestCount++;
        }
        // Tally test cases
        for (const tc of project.testCases) {
            const catKey = requestCategoryMap.get(tc.requestId) ?? "uncategorized";
            if (statsMap[catKey]) {
                statsMap[catKey].testCount++;
            }
        }
        // Tally execution runs from testRuns if repository available
        const categoryExecutions = new Map();
        if (this.testRunRepository) {
            const runs = this.testRunRepository.listRuns(projectSlug, 100);
            for (const run of runs) {
                const results = this.testRunRepository.listResults(run.id);
                for (const res of results) {
                    const catKey = requestCategoryMap.get(res.requestId) ?? "uncategorized";
                    if (!categoryExecutions.has(catKey)) {
                        categoryExecutions.set(catKey, { totalRuns: 0, passedRuns: 0, totalTimingMs: 0 });
                    }
                    const entry = categoryExecutions.get(catKey);
                    entry.totalRuns++;
                    if (res.passed)
                        entry.passedRuns++;
                    if (res.timingMs !== undefined && res.timingMs !== null)
                        entry.totalTimingMs += res.timingMs;
                    // Track last execution
                    const currLast = statsMap[catKey]?.lastExecution;
                    if (!currLast || new Date(run.startedAt) > new Date(currLast)) {
                        if (statsMap[catKey]) {
                            statsMap[catKey].lastExecution = run.startedAt;
                        }
                    }
                }
            }
        }
        for (const [catKey, entry] of categoryExecutions.entries()) {
            if (statsMap[catKey] && entry.totalRuns > 0) {
                statsMap[catKey].successRate = Math.round((entry.passedRuns / entry.totalRuns) * 1000) / 10;
                statsMap[catKey].avgResponseTimeMs = Math.round(entry.totalTimingMs / entry.totalRuns);
            }
        }
        return statsMap;
    }
    /** Exports a category and its requests into a clean bundle. */
    async exportCategory(projectSlug, categoryId) {
        const project = await this.repository.read(projectSlug);
        const category = project.categories.find((c) => c.id === categoryId);
        if (!category) {
            throw new NotFoundError(`Category "${categoryId}" was not found`);
        }
        // Include requests in this category and subcategories
        const categoryIds = new Set([categoryId]);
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
        const requests = project.requests.filter((r) => r.categoryId && categoryIds.has(r.categoryId));
        const requestIds = new Set(requests.map((r) => r.id));
        const testCases = project.testCases.filter((tc) => requestIds.has(tc.requestId));
        return { category, requests, testCases };
    }
}
//# sourceMappingURL=category.service.js.map