import { Router } from "express";
/** Mounted at /api/projects/:slug/authentication. Config is a singleton, not a collection. */
export function createAuthenticationRouter(controller) {
    const router = Router({ mergeParams: true });
    router.get("/", controller.get);
    router.put("/", controller.set);
    router.delete("/", controller.clear);
    return router;
}
//# sourceMappingURL=authentication.routes.js.map