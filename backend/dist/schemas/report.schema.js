import { z } from "zod";
export const reportRunTypeSchema = z.enum(["test", "stress"]);
export const reportFormatSchema = z.enum(["html", "json", "csv", "junit"]);
export const archiveReportSchema = z.object({
    runType: reportRunTypeSchema,
    runId: z.string().uuid(),
    format: reportFormatSchema
});
//# sourceMappingURL=report.schema.js.map