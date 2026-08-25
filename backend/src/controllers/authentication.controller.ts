import type { NextFunction, Request, Response } from "express";
import type { AuthenticationService } from "../authentication/authentication.service.js";
import { setAuthenticationConfigSchema } from "../schemas/authentication.schema.js";
import { parseBody } from "../utils/parseBody.js";

export class AuthenticationController {
  constructor(private readonly service: AuthenticationService) {}

  get = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.json(await this.service.getConfig(req.params.slug));
    } catch (error) {
      next(error);
    }
  };

  set = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(setAuthenticationConfigSchema, req.body);
      res.json(await this.service.setConfig(req.params.slug, input));
    } catch (error) {
      next(error);
    }
  };

  clear = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      await this.service.clearConfig(req.params.slug);
      res.status(204).end();
    } catch (error) {
      next(error);
    }
  };
}
