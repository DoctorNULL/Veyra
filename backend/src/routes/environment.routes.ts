import { Router } from "express";
import type { EnvironmentController } from "../controllers/environment.controller.js";

/** Mounted at /api/projects/:slug/environments. */
export function createEnvironmentRouter(controller: EnvironmentController): Router {
  const router = Router({ mergeParams: true });

  router.get("/", controller.list);
  router.post("/", controller.create);
  router.patch("/:environmentId", controller.rename);
  router.delete("/:environmentId", controller.remove);

  return router;
}
