import type { NextFunction, Request, Response } from "express";
import type { CategoryService } from "../services/category.service.js";
import {
  assignCategoryRequestsSchema,
  createCategorySchema,
  duplicateCategorySchema,
  reorderCategoriesSchema,
  updateCategorySchema
} from "../schemas/request.schema.js";
import { parseBody } from "../utils/parseBody.js";

export class CategoryController {
  constructor(private readonly service: CategoryService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.json(await this.service.list(req.params.slug));
    } catch (error) {
      next(error);
    }
  };

  get = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.json(await this.service.get(req.params.slug, req.params.categoryId));
    } catch (error) {
      next(error);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(createCategorySchema, req.body);
      res.status(201).json(await this.service.create(req.params.slug, input));
    } catch (error) {
      next(error);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(updateCategorySchema, req.body);
      res.json(await this.service.update(req.params.slug, req.params.categoryId, input));
    } catch (error) {
      next(error);
    }
  };

  rename = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(updateCategorySchema, req.body);
      res.json(await this.service.rename(req.params.slug, req.params.categoryId, input));
    } catch (error) {
      next(error);
    }
  };

  duplicate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(duplicateCategorySchema, req.body ?? {});
      res.status(201).json(await this.service.duplicate(req.params.slug, req.params.categoryId, input));
    } catch (error) {
      next(error);
    }
  };

  reorder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(reorderCategoriesSchema, req.body);
      res.json(await this.service.reorder(req.params.slug, input));
    } catch (error) {
      next(error);
    }
  };

  assignRequests = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(assignCategoryRequestsSchema, req.body);
      const categoryId = req.params.categoryId === "null" || req.params.categoryId === "none" ? null : req.params.categoryId;
      res.json(await this.service.assignRequests(req.params.slug, categoryId, input));
    } catch (error) {
      next(error);
    }
  };

  getStats = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.json(await this.service.getCategoryStats(req.params.slug));
    } catch (error) {
      next(error);
    }
  };

  exportCategory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.json(await this.service.exportCategory(req.params.slug, req.params.categoryId));
    } catch (error) {
      next(error);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.delete(req.params.slug, req.params.categoryId);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  };
}

