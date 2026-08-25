import { Router } from "express";
import type { ProjectController } from "../controllers/project.controller.js";

export function createProjectRouter(controller: ProjectController): Router {
  const router = Router();

  router.get("/", controller.list);
  router.post("/", controller.create);
  router.post("/import", controller.importProject);

  router.get("/:slug", controller.get);
  router.patch("/:slug", controller.update);
  router.delete("/:slug", controller.remove);
  router.post("/:slug/duplicate", controller.duplicate);
  router.get("/:slug/export", controller.exportProject);

  return router;
}
