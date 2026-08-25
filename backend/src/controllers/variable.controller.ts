import type { NextFunction, Request, Response } from "express";
import type { VariableService } from "../services/variable.service.js";
import { createVariableSchema, updateVariableSchema } from "../schemas/variable.schema.js";
import { parseBody } from "../utils/parseBody.js";

export class VariableController {
  constructor(private readonly service: VariableService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.json(await this.service.list(req.params.slug));
    } catch (error) {
      next(error);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(createVariableSchema, req.body);
      res.status(201).json(await this.service.create(req.params.slug, input));
    } catch (error) {
      next(error);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(updateVariableSchema, req.body);
      res.json(await this.service.update(req.params.slug, req.params.variableId, input));
    } catch (error) {
      next(error);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.delete(req.params.slug, req.params.variableId);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  };
}
