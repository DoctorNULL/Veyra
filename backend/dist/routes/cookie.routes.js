import { Router } from "express";
/** Mounted at /api/projects/:slug/cookies. */
export function createCookieRouter(controller) {
    const router = Router({ mergeParams: true });
    router.get("/", controller.list);
    router.post("/", controller.create);
    router.delete("/", controller.clear);
    router.patch("/:cookieId", controller.update);
    router.delete("/:cookieId", controller.remove);
    return router;
}
//# sourceMappingURL=cookie.routes.js.map