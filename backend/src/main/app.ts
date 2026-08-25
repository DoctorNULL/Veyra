import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import express, { type Express } from "express";
import cors from "cors";
import type { Database as SqliteDatabase } from "better-sqlite3";
import { pinoHttp } from "pino-http";
import { appLogger } from "../logging/logger.js";
import { openDatabase } from "../repositories/database.js";
import { healthRouter } from "../routes/health.routes.js";
import { createProjectRouter } from "../routes/project.routes.js";
import { createRequestRouter } from "../routes/request.routes.js";
import { createCategoryRouter } from "../routes/category.routes.js";
import { createVariableRouter } from "../routes/variable.routes.js";
import { createEnvironmentRouter } from "../routes/environment.routes.js";
import { createAuthenticationRouter } from "../routes/authentication.routes.js";
import { createCookieRouter } from "../routes/cookie.routes.js";
import { createExecuteRouter } from "../routes/execute.routes.js";
import { createReportRouter } from "../routes/report.routes.js";
import { createStressConfigRouter } from "../routes/stressConfig.routes.js";
import { createStressRunRouter } from "../routes/stressRun.routes.js";
import { createTestCaseRouter } from "../routes/testCase.routes.js";
import { createTestRunRouter } from "../routes/testRun.routes.js";
import { notFoundHandler } from "../middleware/notFound.middleware.js";
import { errorHandler } from "../middleware/errorHandler.middleware.js";
import { createContainer } from "./container.js";

export interface AppOptions {
  /** Root directory holding project folders; overridden in tests. */
  projectsDir: string;
  /**
   * Defaults to a fresh in-memory database when omitted, so every existing
   * test that calls createApp({ projectsDir }) keeps working unchanged with
   * full test-run persistence available; pass an explicit db when a test
   * needs to inspect persisted rows afterward.
   */
  db?: SqliteDatabase;
  /**
   * Root directory for archived report files. Defaults to a fresh temp
   * directory when omitted, so every existing test keeps compiling and
   * running unchanged — mirrors the `db` default above.
   */
  reportsDir?: string;
  /**
   * The "Global" TLS-verification default (Phase 12) new projects are seeded
   * with. Defaults to `true` (verify), matching every existing test's
   * expectation that a brand-new project starts with verification on.
   */
  verifyTlsDefault?: boolean;
}

export function createApp({
  projectsDir,
  db = openDatabase(":memory:"),
  reportsDir = fs.mkdtempSync(path.join(os.tmpdir(), `veyra-reports-${crypto.randomUUID()}-`)),
  verifyTlsDefault = true
}: AppOptions): Express {
  const app = express();
  const container = createContainer(projectsDir, db, reportsDir, verifyTlsDefault);

  app.use(cors());
  // Imported project bundles can be large, so allow more than the 100kb default.
  app.use(express.json({ limit: "25mb" }));
  app.use(pinoHttp({ logger: appLogger, autoLogging: false }));

  app.use("/api/health", healthRouter);
  app.use("/api/projects", createProjectRouter(container.projectController));
  app.use("/api/projects/:slug/requests", createRequestRouter(container.requestController));
  app.use("/api/projects/:slug/categories", createCategoryRouter(container.categoryController));
  app.use("/api/projects/:slug/variables", createVariableRouter(container.variableController));
  app.use("/api/projects/:slug/environments", createEnvironmentRouter(container.environmentController));
  app.use("/api/projects/:slug/authentication", createAuthenticationRouter(container.authenticationController));
  app.use("/api/projects/:slug/cookies", createCookieRouter(container.cookieController));
  app.use("/api/projects/:slug/execute", createExecuteRouter(container.executeController));
  app.use("/api/projects/:slug/test-cases", createTestCaseRouter(container.testCaseController));
  app.use("/api/projects/:slug/test-runs", createTestRunRouter(container.testRunController));
  app.use("/api/projects/:slug/stress-configs", createStressConfigRouter(container.stressConfigController));
  app.use("/api/projects/:slug/stress-runs", createStressRunRouter(container.stressRunController));
  app.use("/api/projects/:slug/reports", createReportRouter(container.reportController));

  const frontendDist = path.resolve(process.cwd(), "frontend/dist");
  if (fs.existsSync(frontendDist)) {
    app.use(express.static(frontendDist));
    app.get("*", (req, res, next) => {
      if (req.path.startsWith("/api")) return next();
      res.sendFile(path.join(frontendDist, "index.html"));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
