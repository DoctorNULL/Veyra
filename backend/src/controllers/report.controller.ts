import type { NextFunction, Request, Response } from "express";
import type { ReportService } from "../reporting/report.service.js";
import type { ReportFormat, ReportRunType } from "../models/report.model.js";
import { archiveReportSchema } from "../schemas/report.schema.js";
import { parseBody } from "../utils/parseBody.js";
import { ValidationError } from "../utils/errors.js";

const VALID_FORMATS: ReportFormat[] = ["html", "json", "csv", "junit"];

function parseFormat(value: unknown): ReportFormat {
  if (typeof value === "string" && (VALID_FORMATS as string[]).includes(value)) {
    return value as ReportFormat;
  }
  throw new ValidationError(`Invalid or missing "format" query parameter (expected one of ${VALID_FORMATS.join(", ")})`);
}

export class ReportController {
  constructor(private readonly service: ReportService) {}

  view = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const runType = req.params.runType as ReportRunType;
      const format = parseFormat(req.query.format);
      const report = await this.service.generate(req.params.slug, runType, req.params.runId, format);

      res.setHeader("Content-Type", report.contentType);
      if (format !== "html") {
        res.setHeader("Content-Disposition", `attachment; filename="${report.filename}"`);
      }
      res.send(report.content);
    } catch (error) {
      next(error);
    }
  };

  archive = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const input = parseBody(archiveReportSchema, req.body);
      const meta = await this.service.archive(req.params.slug, input.runType, input.runId, input.format);
      res.status(201).json(meta);
    } catch (error) {
      next(error);
    }
  };

  listArchived = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      res.json(await this.service.listArchived(req.params.slug));
    } catch (error) {
      next(error);
    }
  };

  downloadArchived = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const report = await this.service.readArchived(req.params.slug, req.params.filename);
      res.setHeader("Content-Type", report.contentType);
      if (report.contentType !== "text/html; charset=utf-8") {
        res.setHeader("Content-Disposition", `attachment; filename="${report.filename}"`);
      }
      res.send(report.content);
    } catch (error) {
      next(error);
    }
  };
}
