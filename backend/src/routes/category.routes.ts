import { Router } from "express";
import type { CategoryController } from "../controllers/category.controller.js";

/** Mounted at /api/projects/:slug/categories. */
export function createCategoryRouter(controller: CategoryController): Router {
  const router = Router({ mergeParams: true });

  router.get("/", controller.list);
  router.get("/stats", controller.getStats);
  router.post("/reorder", controller.reorder);
  router.post("/", controller.create);
  router.get("/:categoryId", controller.get);
  router.patch("/:categoryId", controller.update);
  router.post("/:categoryId/duplicate", controller.duplicate);
  router.post("/:categoryId/assign-requests", controller.assignRequests);
  router.get("/:categoryId/export", controller.exportCategory);
  router.delete("/:categoryId", controller.remove);

  return router;
}

