/** Mirrors the backend report model (backend/src/models/report.model.ts). */

export type ReportRunType = "test" | "stress";
export type ReportFormat = "html" | "json" | "csv" | "junit";

export interface ArchivedReportMeta {
  filename: string;
  runType: ReportRunType;
  runId: string;
  format: ReportFormat;
  size: number;
  createdAt: string;
}
