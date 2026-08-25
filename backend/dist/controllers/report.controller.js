import { archiveReportSchema } from "../schemas/report.schema.js";
import { parseBody } from "../utils/parseBody.js";
import { ValidationError } from "../utils/errors.js";
const VALID_FORMATS = ["html", "json", "csv", "junit"];
function parseFormat(value) {
    if (typeof value === "string" && VALID_FORMATS.includes(value)) {
        return value;
    }
    throw new ValidationError(`Invalid or missing "format" query parameter (expected one of ${VALID_FORMATS.join(", ")})`);
}
export class ReportController {
    service;
    constructor(service) {
        this.service = service;
    }
    view = async (req, res, next) => {
        try {
            const runType = req.params.runType;
            const format = parseFormat(req.query.format);
            const report = await this.service.generate(req.params.slug, runType, req.params.runId, format);
            res.setHeader("Content-Type", report.contentType);
            if (format !== "html") {
                res.setHeader("Content-Disposition", `attachment; filename="${report.filename}"`);
            }
            res.send(report.content);
        }
        catch (error) {
            next(error);
        }
    };
    archive = async (req, res, next) => {
        try {
            const input = parseBody(archiveReportSchema, req.body);
            const meta = await this.service.archive(req.params.slug, input.runType, input.runId, input.format);
            res.status(201).json(meta);
        }
        catch (error) {
            next(error);
        }
    };
    listArchived = async (req, res, next) => {
        try {
            res.json(await this.service.listArchived(req.params.slug));
        }
        catch (error) {
            next(error);
        }
    };
    downloadArchived = async (req, res, next) => {
        try {
            const report = await this.service.readArchived(req.params.slug, req.params.filename);
            res.setHeader("Content-Type", report.contentType);
            if (report.contentType !== "text/html; charset=utf-8") {
                res.setHeader("Content-Disposition", `attachment; filename="${report.filename}"`);
            }
            res.send(report.content);
        }
        catch (error) {
            next(error);
        }
    };
}
//# sourceMappingURL=report.controller.js.map