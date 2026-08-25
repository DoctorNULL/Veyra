import type { NextFunction, Request, Response } from "express";
import { appLogger } from "../logging/logger.js";
import { AppError } from "../utils/errors.js";

// Last-resort safety net: one failed request must never crash the process
// (spec Section 55). Domain errors surface their own status; anything else is
// an unexpected bug and becomes an opaque 500.
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    appLogger.warn(
      { path: req.path, method: req.method, statusCode: err.statusCode, message: err.message },
      "Request rejected"
    );
    if (!res.headersSent) {
      res.status(err.statusCode).json({ error: err.message });
    }
    return;
  }

  // Express middleware (body-parser and friends) signals client errors with an
  // http-errors style status on the error. Honour 4xx so malformed input is
  // reported as a client error rather than masked as a server fault.
  const clientStatus = clientErrorStatus(err);
  if (clientStatus) {
    appLogger.warn(
      { path: req.path, method: req.method, statusCode: clientStatus },
      "Malformed request"
    );
    if (!res.headersSent) {
      res.status(clientStatus).json({ error: describeClientError(err) });
    }
    return;
  }

  appLogger.error({ err, path: req.path, method: req.method }, "Unhandled request error");
  if (!res.headersSent) {
    res.status(500).json({ error: "Internal Server Error" });
  }
}

function clientErrorStatus(err: unknown): number | null {
  if (typeof err !== "object" || err === null) {
    return null;
  }

  const candidate = err as { status?: unknown; statusCode?: unknown };
  const status = typeof candidate.status === "number" ? candidate.status : candidate.statusCode;

  return typeof status === "number" && status >= 400 && status < 500 ? status : null;
}

function describeClientError(err: unknown): string {
  if (err instanceof SyntaxError) {
    return "Malformed JSON in request body";
  }
  return "Bad Request";
}
