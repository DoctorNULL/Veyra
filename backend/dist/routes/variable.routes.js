import { Router } from "express";
/** Mounted at /api/projects/:slug/variables. */
export function createVariableRouter(controller) {
    const router = Router({ mergeParams: true });
    router.get("/", controller.list);
    router.post("/", controller.create);
    router.patch("/:variableId", controller.update);
    router.delete("/:variableId", controller.remove);
    return router;
}
//# sourceMappingURL=variable.routes.js.map