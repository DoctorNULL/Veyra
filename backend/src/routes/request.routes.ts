import { Router } from "express";
import type { RequestController } from "../controllers/request.controller.js";

/** Mounted at /api/projects/:slug/requests (mergeParams so :slug is visible here). */
export function createRequestRouter(controller: RequestController): Router {
  const router = Router({ mergeParams: true });

  router.get("/", controller.list);
  router.post("/", controller.create);
  router.get("/:requestId", controller.get);
  router.patch("/:requestId", controller.update);
  router.delete("/:requestId", controller.remove);
  router.post("/:requestId/duplicate", controller.duplicate);

  return router;
}
