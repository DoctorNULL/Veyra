import { Router } from "express";
import type { VariableController } from "../controllers/variable.controller.js";

/** Mounted at /api/projects/:slug/variables. */
export function createVariableRouter(controller: VariableController): Router {
  const router = Router({ mergeParams: true });

  router.get("/", controller.list);
  router.post("/", controller.create);
  router.patch("/:variableId", controller.update);
  router.delete("/:variableId", controller.remove);

  return router;
}
