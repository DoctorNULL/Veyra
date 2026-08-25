import { apiClient } from "./api";
import type { ArchivedReportMeta, ReportFormat, ReportRunType } from "../models/report";

const base = (projectSlug: string) => `/api/projects/${encodeURIComponent(projectSlug)}/reports`;

export const reportsApi = {
  viewUrl: (projectSlug: string, runType: ReportRunType, runId: string, format: ReportFormat) =>
    `${base(projectSlug)}/${runType}/${runId}?format=${format}`,

  archive: (projectSlug: string, runType: ReportRunType, runId: string, format: ReportFormat) =>
    apiClient.post<ArchivedReportMeta>(base(projectSlug), { runType, runId, format }),

  listArchived: (projectSlug: string) => apiClient.get<ArchivedReportMeta[]>(base(projectSlug)),

  archivedUrl: (projectSlug: string, filename: string) => `${base(projectSlug)}/archive/${encodeURIComponent(filename)}`
};
