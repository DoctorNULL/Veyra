import { Router } from "express";
import type { ExecuteController } from "../controllers/execute.controller.js";

/** Mounted at /api/projects/:slug/execute. */
export function createExecuteRouter(controller: ExecuteController): Router {
  const router = Router({ mergeParams: true });

  router.post("/", controller.execute);

  return router;
}
