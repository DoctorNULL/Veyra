import { createProjectSchema, duplicateProjectSchema, updateProjectSchema } from "../schemas/project.schema.js";
import { importProjectSchema } from "../schemas/projectBundle.schema.js";
import { parseBody } from "../utils/parseBody.js";
export class ProjectController {
    service;
    constructor(service) {
        this.service = service;
    }
    list = async (_req, res, next) => {
        try {
            res.json(await this.service.list());
        }
        catch (error) {
            next(error);
        }
    };
    get = async (req, res, next) => {
        try {
            res.json(await this.service.get(req.params.slug));
        }
        catch (error) {
            next(error);
        }
    };
    create = async (req, res, next) => {
        try {
            const input = parseBody(createProjectSchema, req.body);
            res.status(201).json(await this.service.create(input));
        }
        catch (error) {
            next(error);
        }
    };
    update = async (req, res, next) => {
        try {
            const input = parseBody(updateProjectSchema, req.body);
            res.json(await this.service.update(req.params.slug, input));
        }
        catch (error) {
            next(error);
        }
    };
    remove = async (req, res, next) => {
        try {
            await this.service.delete(req.params.slug);
            res.status(204).end();
        }
        catch (error) {
            next(error);
        }
    };
    duplicate = async (req, res, next) => {
        try {
            const input = parseBody(duplicateProjectSchema, req.body ?? {});
            res.status(201).json(await this.service.duplicate(req.params.slug, input));
        }
        catch (error) {
            next(error);
        }
    };
    exportProject = async (req, res, next) => {
        try {
            // Including secrets must be an explicit, deliberate opt-in.
            const includeSecrets = req.query.includeSecrets === "true";
            const bundle = await this.service.export(req.params.slug, includeSecrets);
            res.setHeader("Content-Disposition", `attachment; filename="${req.params.slug}.veyra.json"`);
            res.json(bundle);
        }
        catch (error) {
            next(error);
        }
    };
    importProject = async (req, res, next) => {
        try {
            const input = parseBody(importProjectSchema, req.body);
            res.status(201).json(await this.service.import(input.bundle, input.name));
        }
        catch (error) {
            next(error);
        }
    };
}
//# sourceMappingURL=project.controller.js.map