import { Router } from "express";
import type { StressConfigController } from "../controllers/stressConfig.controller.js";

/** Mounted at /api/projects/:slug/stress-configs. */
export function createStressConfigRouter(controller: StressConfigController): Router {
  const router = Router({ mergeParams: true });

  router.get("/", controller.list);
  router.post("/", controller.create);
  router.patch("/:stressConfigId", controller.update);
  router.delete("/:stressConfigId", controller.remove);

  return router;
}
