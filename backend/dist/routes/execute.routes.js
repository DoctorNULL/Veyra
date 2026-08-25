import { Router } from "express";
/** Mounted at /api/projects/:slug/execute. */
export function createExecuteRouter(controller) {
    const router = Router({ mergeParams: true });
    router.post("/", controller.execute);
    return router;
}
//# sourceMappingURL=execute.routes.js.map