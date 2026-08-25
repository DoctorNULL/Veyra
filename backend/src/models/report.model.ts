import type { z } from "zod";
import type { archiveReportSchema, reportFormatSchema, reportRunTypeSchema } from "../schemas/report.schema.js";

export type ReportRunType = z.infer<typeof reportRunTypeSchema>;
export type ReportFormat = z.infer<typeof reportFormatSchema>;
export type ArchiveReportInput = z.infer<typeof archiveReportSchema>;

/** A generated-on-the-fly report, not yet written to disk. */
export interface GeneratedReport {
  content: string;
  contentType: string;
  /** Suggested filename, e.g. for a Content-Disposition header. */
  filename: string;
}

/** Metadata for a report that has been archived to `reports/<slug>/`. */
export interface ArchivedReportMeta {
  filename: string;
  runType: ReportRunType;
  runId: string;
  format: ReportFormat;
  size: number;
  createdAt: string;
}
