import { Router } from "express";
import type { CookieController } from "../controllers/cookie.controller.js";

/** Mounted at /api/projects/:slug/cookies. */
export function createCookieRouter(controller: CookieController): Router {
  const router = Router({ mergeParams: true });

  router.get("/", controller.list);
  router.post("/", controller.create);
  router.delete("/", controller.clear);
  router.patch("/:cookieId", controller.update);
  router.delete("/:cookieId", controller.remove);

  return router;
}
