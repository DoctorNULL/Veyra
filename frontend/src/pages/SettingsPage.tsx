import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { KeyValueTable } from "../components/KeyValueTable";
import { useActiveProject } from "../stores/projectStore";
import { useSettingsStore } from "../stores/settingsStore";
import { toast } from "../stores/toastStore";
import { useDebouncedCallback } from "../utils/useDebouncedCallback";
import { makeLocalId, type Header } from "../models/request";
import type { ProjectSettings } from "../models/project";
import type { ReportFormat } from "../models/report";

const EXPORT_FORMAT_LABELS: Record<ReportFormat, string> = {
  html: "HTML",
  json: "JSON",
  csv: "CSV",
  junit: "JUnit XML"
};

export function SettingsPage() {
  const activeProject = useActiveProject();
  const { settings, loading, error, load, save } = useSettingsStore();
  const [draft, setDraft] = useState<ProjectSettings | null>(settings);
  // Mirrors `draft` but updates synchronously within `update()`, so several
  // field changes fired back-to-back (before React re-renders) each merge
  // onto the previous one's result instead of a stale render-time closure.
  const draftRef = useRef(draft);
  const debouncedSave = useDebouncedCallback((patch: Partial<ProjectSettings>) => {
    save(patch).catch((err) => {
      toast.error(err instanceof Error ? err.message : "Could not save settings");
    });
  }, 500);

  useEffect(() => {
    if (activeProject) {
      void load(activeProject.slug);
    }
  }, [activeProject?.slug, load]);

  useEffect(() => {
    draftRef.current = settings;
    setDraft(settings);
  }, [settings]);

  if (!activeProject) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
        <p className="font-medium">No project open</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Open a project to configure its settings.
        </p>
        <Link
          to="/projects"
          className="mt-4 inline-block rounded-md bg-veyra-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-veyra-700"
        >
          Go to Projects
        </Link>
      </div>
    );
  }

  if (loading && !draft) {
    return <p className="text-sm text-slate-500 dark:text-slate-400">Loading settings…</p>;
  }

  if (error && !draft) {
    return <p className="text-sm text-red-600 dark:text-red-400">{error}</p>;
  }

  if (!draft) return null;

  const update = (patch: Partial<ProjectSettings>) => {
    const next = { ...draftRef.current!, ...patch };
    draftRef.current = next;
    setDraft(next);
    debouncedSave(patch);
  };

  return (
    <div className="max-w-2xl space-y-8">
      <div>
        <h1 className="text-xl font-semibold">Settings</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Preferences for <span className="font-medium">{activeProject.name}</span>. Changes save
          automatically.
        </p>
      </div>

      <section className="space-y-4 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
        <h2 className="font-medium">Requests</h2>

        <label className="block text-sm">
          <span className="text-slate-600 dark:text-slate-400">Request timeout (ms)</span>
          <input
            type="number"
            min={1}
            value={draft.requestTimeoutMs}
            onChange={(event) => update({ requestTimeoutMs: Number(event.target.value) || 1 })}
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950"
          />
        </label>

        <label className="block text-sm">
          <span className="text-slate-600 dark:text-slate-400">
            Default expected response time (ms)
          </span>
          <input
            type="number"
            min={1}
            value={draft.defaultExpectedResponseTimeMs}
            onChange={(event) =>
              update({ defaultExpectedResponseTimeMs: Number(event.target.value) || 1 })
            }
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950"
          />
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.followRedirects}
            onChange={(event) => update({ followRedirects: event.target.checked })}
            className="h-4 w-4 accent-veyra-600"
          />
          <span>Follow redirects</span>
        </label>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={draft.verifyTls}
            onChange={(event) => update({ verifyTls: event.target.checked })}
            className="h-4 w-4 accent-veyra-600"
          />
          <span>Verify TLS certificates</span>
        </label>
      </section>

      <section className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
        <h2 className="font-medium">Default headers</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Merged under every request's own headers (a request's header of the same name wins).
        </p>
        <KeyValueTable<Header>
          rows={draft.defaultHeaders}
          onChange={(rows) => update({ defaultHeaders: rows })}
          createRow={() => ({ id: makeLocalId(), name: "", value: "", enabled: true })}
        />
      </section>

      <section className="space-y-3 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
        <h2 className="font-medium">Reports</h2>
        <label className="block text-sm">
          <span className="text-slate-600 dark:text-slate-400">Default export format</span>
          <select
            value={draft.defaultExportFormat}
            onChange={(event) =>
              update({ defaultExportFormat: event.target.value as ReportFormat })
            }
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm outline-none focus:border-veyra-500 focus:ring-1 focus:ring-veyra-500 dark:border-slate-700 dark:bg-slate-950"
          >
            {Object.entries(EXPORT_FORMAT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </section>
    </div>
  );
}
