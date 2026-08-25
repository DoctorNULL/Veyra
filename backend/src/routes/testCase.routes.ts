import { Router } from "express";
import type { TestCaseController } from "../controllers/testCase.controller.js";

/** Mounted at /api/projects/:slug/test-cases. */
export function createTestCaseRouter(controller: TestCaseController): Router {
  const router = Router({ mergeParams: true });

  router.get("/", controller.list);
  router.post("/", controller.create);
  router.post("/generate", controller.generate);
  router.delete("/", controller.clear);
  router.patch("/:testCaseId", controller.update);
  router.delete("/:testCaseId", controller.remove);

  return router;
}
