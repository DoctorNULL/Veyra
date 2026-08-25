import { Router } from "express";
/** Mounted at /api/projects/:slug/test-cases. */
export function createTestCaseRouter(controller) {
    const router = Router({ mergeParams: true });
    router.get("/", controller.list);
    router.post("/", controller.create);
    router.post("/generate", controller.generate);
    router.delete("/", controller.clear);
    router.patch("/:testCaseId", controller.update);
    router.delete("/:testCaseId", controller.remove);
    return router;
}
//# sourceMappingURL=testCase.routes.js.map