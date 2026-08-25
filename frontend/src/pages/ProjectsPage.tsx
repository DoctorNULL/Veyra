import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/Button";
import { Modal } from "../components/Modal";
import { TextField } from "../components/TextField";
import { ProjectCard } from "../components/ProjectCard";
import { projectsApi } from "../services/projectsApi";
import { useProjectStore } from "../stores/projectStore";
import { toast } from "../stores/toastStore";
import type { ProjectSummary } from "../models/project";

type DialogState =
  | { kind: "none" }
  | { kind: "create" }
  | { kind: "rename"; project: ProjectSummary }
  | { kind: "delete"; project: ProjectSummary }
  | { kind: "export"; project: ProjectSummary };

export function ProjectsPage() {
  const { projects, failed, loading, error, activeSlug, refresh, setActive } = useProjectStore();
  const [dialog, setDialog] = useState<DialogState>({ kind: "none" });
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const closeDialog = () => {
    setDialog({ kind: "none" });
    setName("");
    setDescription("");
  };

  /** Run a mutation, surfacing failures as a toast instead of a broken page. */
  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    try {
      toast.success(await action());
      await refresh();
      closeDialog();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = () =>
    run(async () => {
      const project = await projectsApi.create({ name, description: description || undefined });
      setActive(project.slug);
      return `Created "${project.name}"`;
    });

  const handleRename = (project: ProjectSummary) =>
    run(async () => {
      await projectsApi.update(project.slug, { name, description });
      return `Renamed to "${name}"`;
    });

  const handleDelete = (project: ProjectSummary) =>
    run(async () => {
      await projectsApi.remove(project.slug);
      if (activeSlug === project.slug) {
        setActive(null);
      }
      return `Deleted "${project.name}"`;
    });

  const handleDuplicate = (project: ProjectSummary) =>
    run(async () => {
      const copy = await projectsApi.duplicate(project.slug);
      return `Duplicated as "${copy.name}"`;
    });

  const handleExport = (project: ProjectSummary, includeSecrets: boolean) =>
    run(async () => {
      const bundle = await projectsApi.export(project.slug, includeSecrets);
      downloadJson(`${project.slug}.veyra.json`, bundle);
      return includeSecrets
        ? `Exported "${project.name}" including secrets`
        : `Exported "${project.name}"`;
    });

  const handleImportFile = async (file: File) => {
    await run(async () => {
      const parsed = JSON.parse(await file.text());
      const imported = await projectsApi.import(parsed);
      return `Imported "${imported.name}"`;
    });
    // Allow re-importing the same file without picking a different one first.
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <div>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Each project holds its own requests, variables, environments, and test configuration.
          </p>
        </div>
        <div className="flex gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            aria-label="Import project file"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                void handleImportFile(file);
              }
            }}
          />
          <Button onClick={() => fileInputRef.current?.click()}>Import</Button>
          <Button variant="primary" onClick={() => setDialog({ kind: "create" })}>
            New project
          </Button>
        </div>
      </header>

      {error && (
        <div className="mb-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
          {error}
        </div>
      )}

      {failed.length > 0 && (
        <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <p className="font-medium">Some project folders could not be loaded:</p>
          <ul className="mt-1 list-inside list-disc">
            {failed.map((item) => (
              <li key={item.slug}>
                <code>{item.slug}</code> — {item.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      {loading && projects.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">Loading projects…</p>
      ) : projects.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
          <p className="font-medium">No projects yet</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create your first project to start defining APIs.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Button variant="primary" onClick={() => setDialog({ kind: "create" })}>
              New project
            </Button>
            <Link
              to="/help"
              className="rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-900"
            >
              Quick start guide
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <ProjectCard
              key={project.slug}
              project={project}
              isActive={project.slug === activeSlug}
              onOpen={() => {
                setActive(project.slug);
                toast.info(`Opened "${project.name}"`);
              }}
              onRename={() => {
                setName(project.name);
                setDescription(project.description);
                setDialog({ kind: "rename", project });
              }}
              onDuplicate={() => void handleDuplicate(project)}
              onExport={() => setDialog({ kind: "export", project })}
              onDelete={() => setDialog({ kind: "delete", project })}
            />
          ))}
        </div>
      )}

      <Modal
        open={dialog.kind === "create"}
        title="New project"
        onClose={closeDialog}
        footer={
          <>
            <Button onClick={closeDialog}>Cancel</Button>
            <Button variant="primary" disabled={busy || !name.trim()} onClick={handleCreate}>
              {busy ? "Creating…" : "Create"}
            </Button>
          </>
        }
      >
        <TextField
          label="Name"
          value={name}
          placeholder="Orders API"
          onChange={(event) => setName(event.target.value)}
        />
        <TextField
          label="Description"
          multiline
          value={description}
          placeholder="What this project covers"
          onChange={(event) => setDescription(event.target.value)}
        />
      </Modal>

      <Modal
        open={dialog.kind === "rename"}
        title="Rename project"
        onClose={closeDialog}
        footer={
          <>
            <Button onClick={closeDialog}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy || !name.trim()}
              onClick={() => dialog.kind === "rename" && handleRename(dialog.project)}
            >
              {busy ? "Saving…" : "Save"}
            </Button>
          </>
        }
      >
        <TextField label="Name" value={name} onChange={(event) => setName(event.target.value)} />
        <TextField
          label="Description"
          multiline
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
        <p className="text-xs text-slate-500 dark:text-slate-400">
          The folder on disk keeps its original name so existing files stay put.
        </p>
      </Modal>

      <Modal
        open={dialog.kind === "delete"}
        title="Delete project"
        onClose={closeDialog}
        footer={
          <>
            <Button onClick={closeDialog}>Cancel</Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => dialog.kind === "delete" && handleDelete(dialog.project)}
            >
              {busy ? "Deleting…" : "Delete"}
            </Button>
          </>
        }
      >
        <p className="text-sm">
          Permanently delete <strong>{dialog.kind === "delete" ? dialog.project.name : ""}</strong> and
          everything inside it? This removes the folder from disk and cannot be undone.
        </p>
      </Modal>

      <Modal
        open={dialog.kind === "export"}
        title="Export project"
        onClose={closeDialog}
        footer={
          <>
            <Button onClick={closeDialog}>Cancel</Button>
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => dialog.kind === "export" && handleExport(dialog.project, false)}
            >
              Export without secrets
            </Button>
          </>
        }
      >
        <p className="text-sm">
          Exports a portable <code>.veyra.json</code> bundle you can import elsewhere.
        </p>
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm dark:border-amber-900 dark:bg-amber-950">
          <p className="font-medium text-amber-900 dark:text-amber-200">Including secrets is risky</p>
          <p className="mt-1 text-amber-800 dark:text-amber-300">
            Tokens, passwords and API keys will be written to the file in plain text. Only do this if
            you control where the file ends up.
          </p>
          <Button
            variant="danger"
            className="mt-2"
            disabled={busy}
            onClick={() => dialog.kind === "export" && handleExport(dialog.project, true)}
          >
            Export with secrets
          </Button>
        </div>
      </Modal>
    </div>
  );
}

function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
