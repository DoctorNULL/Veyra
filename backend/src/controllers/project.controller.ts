import type { NextFunction, Request, Response } from "express";
import type { ProjectService } from "../services/project.service.js";
import {
  createProjectSchema,
  duplicateProjectSchema,
  updateProjectSchema
} from "../schemas/project.schema.js";
import { importProjectSchema } from "../schemas/projectBundle.schema.js";
import { parseBody } from "../utils/parseBody.js";

export class ProjectController {
  constructor(private readonly service: ProjectService) {}

  list = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.json(await this.service.list());
    } catch (error) {
      next(error);
    }
  };

  get = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.json(await this.service.get(req.params.slug));
    } catch (error) {
      next(error);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(createProjectSchema, req.body);
      res.status(201).json(await this.service.create(input));
    } catch (error) {
      next(error);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(updateProjectSchema, req.body);
      res.json(await this.service.update(req.params.slug, input));
    } catch (error) {
      next(error);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.delete(req.params.slug);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  };

  duplicate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(duplicateProjectSchema, req.body ?? {});
      res.status(201).json(await this.service.duplicate(req.params.slug, input));
    } catch (error) {
      next(error);
    }
  };

  exportProject = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // Including secrets must be an explicit, deliberate opt-in.
      const includeSecrets = req.query.includeSecrets === "true";
      const bundle = await this.service.export(req.params.slug, includeSecrets);

      res.setHeader("Content-Disposition", `attachment; filename="${req.params.slug}.veyra.json"`);
      res.json(bundle);
    } catch (error) {
      next(error);
    }
  };

  importProject = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(importProjectSchema, req.body);
      res.status(201).json(await this.service.import(input.bundle, input.name));
    } catch (error) {
      next(error);
    }
  };
}
