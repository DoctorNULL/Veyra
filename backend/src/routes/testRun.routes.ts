import { Router } from "express";
import type { TestRunController } from "../controllers/testRun.controller.js";

/** Mounted at /api/projects/:slug/test-runs. */
export function createTestRunRouter(controller: TestRunController): Router {
  const router = Router({ mergeParams: true });

  router.post("/", controller.run);
  router.get("/", controller.list);
  router.get("/:runId", controller.get);

  return router;
}
