import type { NextFunction, Request, Response } from "express";
import type { TestCaseService } from "../services/testCase.service.js";
import { createTestCaseSchema, generateTestCasesSchema, updateTestCaseSchema } from "../schemas/testCase.schema.js";
import { parseBody } from "../utils/parseBody.js";

export class TestCaseController {
  constructor(private readonly service: TestCaseService) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = typeof req.query.requestId === "string" ? req.query.requestId : undefined;
      res.json(await this.service.list(req.params.slug, requestId));
    } catch (error) {
      next(error);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(createTestCaseSchema, req.body);
      res.status(201).json(await this.service.create(req.params.slug, input));
    } catch (error) {
      next(error);
    }
  };

  generate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(generateTestCasesSchema, req.body);
      res.status(201).json(await this.service.generateForRequest(req.params.slug, input.requestId, input.strategies));
    } catch (error) {
      next(error);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(updateTestCaseSchema, req.body);
      res.json(await this.service.update(req.params.slug, req.params.testCaseId, input));
    } catch (error) {
      next(error);
    }
  };

  clear = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const requestId = typeof req.query.requestId === "string" ? req.query.requestId : undefined;
      const categoryId = typeof req.query.categoryId === "string" ? req.query.categoryId : undefined;
      const result = await this.service.clear(req.params.slug, { requestId, categoryId });
      res.json(result);
    } catch (error) {
      next(error);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.delete(req.params.slug, req.params.testCaseId);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  };
}

