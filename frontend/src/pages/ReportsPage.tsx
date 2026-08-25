import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useActiveProject } from "../stores/projectStore";
import { useTestRunsStore } from "../stores/testRunsStore";
import { useStressRunsStore } from "../stores/stressRunsStore";
import { useReportsStore } from "../stores/reportsStore";
import { useSettingsStore } from "../stores/settingsStore";
import { reportsApi } from "../services/reportsApi";
import { toast } from "../stores/toastStore";
import type { ReportFormat, ReportRunType } from "../models/report";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function ReportsPage() {
  const activeProject = useActiveProject();
  const { history: testRuns, loadHistory: loadTestHistory } = useTestRunsStore();
  const { history: stressRuns, loadHistory: loadStressHistory } = useStressRunsStore();
  const { archived, archiving, loadArchived, archive } = useReportsStore();
  const { settings, load: loadSettings } = useSettingsStore();

  useEffect(() => {
    if (activeProject) {
      void loadTestHistory(activeProject.slug);
      void loadStressHistory(activeProject.slug);
      void loadArchived(activeProject.slug);
      void loadSettings(activeProject.slug);
    }
  }, [activeProject?.slug, loadTestHistory, loadStressHistory, loadArchived, loadSettings]);

  if (!activeProject) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
        <p className="font-medium">No project open</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Open a project to browse and export reports.</p>
        <Link
          to="/projects"
          className="mt-4 inline-block rounded-md bg-veyra-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-veyra-700"
        >
          Go to Projects
        </Link>
      </div>
    );
  }

  const slug = activeProject.slug;
  const defaultFormat: ReportFormat = settings?.defaultExportFormat ?? "html";
  // JUnit XML has no stress-run mapping (the export endpoint rejects it), so fall back to HTML.
  const defaultStressFormat: ReportFormat = defaultFormat === "junit" ? "html" : defaultFormat;

  const handleArchive = async (runType: ReportRunType, runId: string, format: ReportFormat) => {
    try {
      await archive(slug, runType, runId, format);
      toast.success("Report archived");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not archive report");
    }
  };

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Export a past test or stress run as HTML, JSON, CSV, or JUnit XML — open the HTML report and print to PDF
          from the browser — or archive a copy under <code>reports/{slug}/</code>.
        </p>
      </header>

      <section className="mb-8">
        <h2 className="mb-3 font-semibold">Test runs</h2>
        {testRuns.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">No test runs yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs uppercase text-slate-500 dark:text-slate-400">
                <th className="pb-2">Started</th>
                <th className="pb-2">Passed</th>
                <th className="pb-2">Failed</th>
                <th className="pb-2">Export</th>
              </tr>
            </thead>
            <tbody>
              {testRuns.map((run) => (
                <tr key={run.id} className="border-t border-slate-200 dark:border-slate-800">
                  <td className="py-1.5">{new Date(run.startedAt).toLocaleString()}</td>
                  <td className="py-1.5 text-emerald-600 dark:text-emerald-400">{run.passedCount}</td>
                  <td className="py-1.5 text-red-600 dark:text-red-400">{run.failedCount}</td>
                  <td className="py-1.5">
                    <div className="flex flex-wrap gap-3 text-xs">
                      <a
                        href={reportsApi.viewUrl(slug, "test", run.id, "html")}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-veyra-600 hover:underline dark:text-veyra-400"
                      >
                        View HTML
                      </a>
                      <a
                        href={reportsApi.viewUrl(slug, "test", run.id, "json")}
                        className="font-medium text-veyra-600 hover:underline dark:text-veyra-400"
                      >
                        JSON
                      </a>
                      <a
                        href={reportsApi.viewUrl(slug, "test", run.id, "csv")}
                        className="font-medium text-veyra-600 hover:underline dark:text-veyra-400"
                      >
                        CSV
                      </a>
                      <a
                        href={reportsApi.viewUrl(slug, "test", run.id, "junit")}
                        className="font-medium text-veyra-600 hover:underline dark:text-veyra-400"
                      >
                        JUnit
                      </a>
                      <button
                        type="button"
                        disabled={archiving}
                        onClick={() => void handleArchive("test", run.id, defaultFormat)}
                        className="font-medium text-slate-600 hover:underline disabled:opacity-50 dark:text-slate-400"
                      >
                        Archive ({defaultFormat.toUpperCase()})
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="mb-8">
        <h2 className="mb-3 font-semibold">Stress runs</h2>
        {stressRuns.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">No stress runs yet.</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs uppercase text-slate-500 dark:text-slate-400">
                <th className="pb-2">Started</th>
                <th className="pb-2">Config</th>
                <th className="pb-2">Status</th>
                <th className="pb-2">Export</th>
              </tr>
            </thead>
            <tbody>
              {stressRuns.map((run) => (
                <tr key={run.id} className="border-t border-slate-200 dark:border-slate-800">
                  <td className="py-1.5">{new Date(run.startedAt).toLocaleString()}</td>
                  <td className="py-1.5">{run.stressConfigName}</td>
                  <td className="py-1.5">{run.status}</td>
                  <td className="py-1.5">
                    <div className="flex flex-wrap gap-3 text-xs">
                      <a
                        href={reportsApi.viewUrl(slug, "stress", run.id, "html")}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-veyra-600 hover:underline dark:text-veyra-400"
                      >
                        View HTML
                      </a>
                      <a
                        href={reportsApi.viewUrl(slug, "stress", run.id, "json")}
                        className="font-medium text-veyra-600 hover:underline dark:text-veyra-400"
                      >
                        JSON
                      </a>
                      <a
                        href={reportsApi.viewUrl(slug, "stress", run.id, "csv")}
                        className="font-medium text-veyra-600 hover:underline dark:text-veyra-400"
                      >
                        CSV
                      </a>
                      <button
                        type="button"
                        disabled={archiving}
                        onClick={() => void handleArchive("stress", run.id, defaultStressFormat)}
                        className="font-medium text-slate-600 hover:underline disabled:opacity-50 dark:text-slate-400"
                      >
                        Archive ({defaultStressFormat.toUpperCase()})
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-semibold">Archived reports</h2>
        {archived.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No archived reports yet — use "Archive" above to save a copy under <code>reports/{slug}/</code>.
          </p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-xs uppercase text-slate-500 dark:text-slate-400">
                <th className="pb-2">File</th>
                <th className="pb-2">Type</th>
                <th className="pb-2">Format</th>
                <th className="pb-2">Size</th>
                <th className="pb-2">Archived</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {archived.map((report) => (
                <tr key={report.filename} className="border-t border-slate-200 dark:border-slate-800">
                  <td className="py-1.5 font-mono text-xs">{report.filename}</td>
                  <td className="py-1.5">{report.runType}</td>
                  <td className="py-1.5 uppercase">{report.format}</td>
                  <td className="py-1.5">{formatBytes(report.size)}</td>
                  <td className="py-1.5">{new Date(report.createdAt).toLocaleString()}</td>
                  <td className="py-1.5 text-right">
                    <a
                      href={reportsApi.archivedUrl(slug, report.filename)}
                      target={report.format === "html" ? "_blank" : undefined}
                      rel="noreferrer"
                      className="text-xs font-medium text-veyra-600 hover:underline dark:text-veyra-400"
                    >
                      Open
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
