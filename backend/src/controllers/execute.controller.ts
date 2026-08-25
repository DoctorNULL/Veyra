import type { NextFunction, Request, Response } from "express";
import type { ExecuteService } from "../services/execute.service.js";
import { executeRequestSchema } from "../schemas/request.schema.js";
import { parseBody } from "../utils/parseBody.js";

export class ExecuteController {
  constructor(private readonly service: ExecuteService) {}

  execute = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const draft = parseBody(executeRequestSchema, req.body);
      // Always 200: a network failure or non-2xx status is a *result*, not
      // an error in Veyra itself (spec Section 55) — the client reads `.ok`.
      res.json(await this.service.execute(req.params.slug, draft));
    } catch (error) {
      next(error);
    }
  };
}
