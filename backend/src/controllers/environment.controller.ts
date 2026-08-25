import type { NextFunction, Request, Response } from "express";
import type { EnvironmentService } from "../services/environment.service.js";
import { createEnvironmentSchema, updateEnvironmentSchema } from "../schemas/variable.schema.js";
import { parseBody } from "../utils/parseBody.js";

export class EnvironmentController {
  constructor(private readonly service: EnvironmentService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.json(await this.service.list(req.params.slug));
    } catch (error) {
      next(error);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(createEnvironmentSchema, req.body);
      res.status(201).json(await this.service.create(req.params.slug, input));
    } catch (error) {
      next(error);
    }
  };

  rename = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(updateEnvironmentSchema, req.body);
      res.json(await this.service.rename(req.params.slug, req.params.environmentId, input));
    } catch (error) {
      next(error);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.delete(req.params.slug, req.params.environmentId);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  };
}
