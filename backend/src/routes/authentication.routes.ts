import { Router } from "express";
import type { AuthenticationController } from "../controllers/authentication.controller.js";

/** Mounted at /api/projects/:slug/authentication. Config is a singleton, not a collection. */
export function createAuthenticationRouter(controller: AuthenticationController): Router {
  const router = Router({ mergeParams: true });

  router.get("/", controller.get);
  router.put("/", controller.set);
  router.delete("/", controller.clear);

  return router;
}
