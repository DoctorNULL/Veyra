import type { NextFunction, Request, Response } from "express";
import type { TestRunnerService } from "../testing/testRunner.service.js";
import { runTestCasesSchema } from "../schemas/testCase.schema.js";
import { parseBody } from "../utils/parseBody.js";

export class TestRunController {
  constructor(private readonly service: TestRunnerService) {}

  run = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(runTestCasesSchema, req.body);
      res.status(201).json(await this.service.runBatch(req.params.slug, input.testCaseIds));
    } catch (error) {
      next(error);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.json(await this.service.listRuns(req.params.slug));
    } catch (error) {
      next(error);
    }
  };

  get = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.json(await this.service.getRun(req.params.slug, req.params.runId));
    } catch (error) {
      next(error);
    }
  };
}
