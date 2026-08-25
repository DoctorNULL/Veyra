import crypto from "node:crypto";
import { cookieSchema } from "../schemas/cookie.schema.js";
import { NotFoundError, ValidationError } from "../utils/errors.js";
import { isExpired } from "./cookieJar.js";
export class CookieService {
    repository;
    constructor(repository) {
        this.repository = repository;
    }
    async list(projectSlug) {
        const project = await this.repository.read(projectSlug);
        return project.cookies;
    }
    /** Manually add a cookie — the Cookie Inspector's "Add cookie" form (Phase 12), not a capture. */
    async create(projectSlug, input) {
        const project = await this.repository.read(projectSlug);
        const now = new Date().toISOString();
        const cookie = cookieSchema.parse({
            id: crypto.randomUUID(),
            ...input,
            createdAt: now,
            updatedAt: now
        });
        project.cookies.push(cookie);
        project.updatedAt = now;
        await this.repository.update(project);
        return cookie;
    }
    /** Manually edit an existing cookie in place (Phase 12). */
    async update(projectSlug, cookieId, input) {
        const project = await this.repository.read(projectSlug);
        const index = project.cookies.findIndex((c) => c.id === cookieId);
        if (index === -1) {
            throw new NotFoundError(`Cookie "${cookieId}" was not found`);
        }
        if (Object.keys(input).length === 0) {
            throw new ValidationError("No changes supplied");
        }
        const now = new Date().toISOString();
        const cookie = cookieSchema.parse({
            ...project.cookies[index],
            ...input,
            updatedAt: now
        });
        project.cookies[index] = cookie;
        project.updatedAt = now;
        await this.repository.update(project);
        return cookie;
    }
    async remove(projectSlug, cookieId) {
        const project = await this.repository.read(projectSlug);
        const index = project.cookies.findIndex((c) => c.id === cookieId);
        if (index === -1) {
            throw new NotFoundError(`Cookie "${cookieId}" was not found`);
        }
        project.cookies.splice(index, 1);
        project.updatedAt = new Date().toISOString();
        await this.repository.update(project);
    }
    /** Clears every cookie, or (Phase 12) only those for one domain. */
    async clear(projectSlug, domain) {
        const project = await this.repository.read(projectSlug);
        project.cookies = domain ? project.cookies.filter((c) => c.domain !== domain) : [];
        project.updatedAt = new Date().toISOString();
        await this.repository.update(project);
    }
    /**
     * Upserts every cookie captured from one response's `Set-Cookie` headers,
     * keyed by (name, domain, path) — same overwrite-by-identity approach as
     * `variableService.upsertByName`. A cookie whose expiry has already passed
     * (a `Max-Age=0`/past-`Expires` deletion) is removed rather than stored.
     * Returns a per-cookie change log (added/updated/deleted/expired) for the
     * Cookie Inspector (Phase 12) alongside the applied cookies themselves.
     */
    async captureFromResponse(projectSlug, captured) {
        if (captured.length === 0) {
            return { applied: [], changes: [] };
        }
        const project = await this.repository.read(projectSlug);
        const now = new Date().toISOString();
        const applied = [];
        const changes = [];
        for (const incoming of captured) {
            const index = project.cookies.findIndex((c) => c.name === incoming.name && c.domain === incoming.domain && c.path === incoming.path);
            if (isExpired(incoming)) {
                if (index !== -1) {
                    project.cookies.splice(index, 1);
                    changes.push({ name: incoming.name, domain: incoming.domain, action: "deleted" });
                }
                else {
                    changes.push({ name: incoming.name, domain: incoming.domain, action: "expired" });
                }
                continue;
            }
            const cookie = cookieSchema.parse({
                id: index !== -1 ? project.cookies[index].id : crypto.randomUUID(),
                name: incoming.name,
                value: incoming.value,
                domain: incoming.domain,
                path: incoming.path,
                expiresAt: incoming.expiresAt,
                secure: incoming.secure,
                httpOnly: incoming.httpOnly,
                sameSite: incoming.sameSite,
                priority: incoming.priority,
                hostOnly: incoming.hostOnly,
                createdAt: index !== -1 ? project.cookies[index].createdAt : now,
                updatedAt: now
            });
            if (index !== -1) {
                project.cookies[index] = cookie;
                changes.push({ name: cookie.name, domain: cookie.domain, action: "updated" });
            }
            else {
                project.cookies.push(cookie);
                changes.push({ name: cookie.name, domain: cookie.domain, action: "added" });
            }
            applied.push(cookie);
        }
        project.updatedAt = now;
        await this.repository.update(project);
        return { applied, changes };
    }
}
//# sourceMappingURL=cookie.service.js.map