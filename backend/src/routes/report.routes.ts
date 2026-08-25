import { Router } from "express";
import type { ReportController } from "../controllers/report.controller.js";

/**
 * Mounted at /api/projects/:slug/reports. `/archive/:filename` is registered
 * before `/:runType/:runId` so "archive" is never captured as a runType.
 */
export function createReportRouter(controller: ReportController): Router {
  const router = Router({ mergeParams: true });

  router.get("/", controller.listArchived);
  router.post("/", controller.archive);
  router.get("/archive/:filename", controller.downloadArchived);
  router.get("/:runType/:runId", controller.view);

  return router;
}
