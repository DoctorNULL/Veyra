import { Router } from "express";
/** Mounted at /api/projects/:slug/environments. */
export function createEnvironmentRouter(controller) {
    const router = Router({ mergeParams: true });
    router.get("/", controller.list);
    router.post("/", controller.create);
    router.patch("/:environmentId", controller.rename);
    router.delete("/:environmentId", controller.remove);
    return router;
}
//# sourceMappingURL=environment.routes.js.map