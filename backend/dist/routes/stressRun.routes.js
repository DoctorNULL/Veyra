import { Router } from "express";
/** Mounted at /api/projects/:slug/stress-runs. */
export function createStressRunRouter(controller) {
    const router = Router({ mergeParams: true });
    router.post("/", controller.start);
    router.get("/", controller.list);
    router.get("/trend", controller.trend);
    router.get("/:runId", controller.get);
    router.post("/:runId/stop", controller.stop);
    router.get("/:runId/events", controller.events);
    router.get("/:runId/results.json", controller.resultsJson);
    router.get("/:runId/results.csv", controller.resultsCsv);
    return router;
}
//# sourceMappingURL=stressRun.routes.js.map