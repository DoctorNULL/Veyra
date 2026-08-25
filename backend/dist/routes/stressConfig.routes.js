import { Router } from "express";
/** Mounted at /api/projects/:slug/stress-configs. */
export function createStressConfigRouter(controller) {
    const router = Router({ mergeParams: true });
    router.get("/", controller.list);
    router.post("/", controller.create);
    router.patch("/:stressConfigId", controller.update);
    router.delete("/:stressConfigId", controller.remove);
    return router;
}
//# sourceMappingURL=stressConfig.routes.js.map