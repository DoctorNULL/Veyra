import { Button } from "./Button";
import type { ProjectSummary } from "../models/project";

interface ProjectCardProps {
  project: ProjectSummary;
  isActive: boolean;
  onOpen: () => void;
  onRename: () => void;
  onDuplicate: () => void;
  onExport: () => void;
  onDelete: () => void;
}

export function ProjectCard({
  project,
  isActive,
  onOpen,
  onRename,
  onDuplicate,
  onExport,
  onDelete
}: ProjectCardProps) {
  return (
    <article
      className={`flex flex-col rounded-xl border bg-white p-4 transition-shadow hover:shadow-md dark:bg-slate-900 ${
        isActive
          ? "border-veyra-500 ring-1 ring-veyra-500"
          : "border-slate-200 dark:border-slate-800"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-semibold leading-tight">{project.name}</h2>
        {isActive && (
          <span className="shrink-0 rounded-full bg-veyra-100 px-2 py-0.5 text-xs font-medium text-veyra-700 dark:bg-veyra-600/20 dark:text-veyra-400">
            Active
          </span>
        )}
      </div>

      {project.description && (
        <p className="mt-1 line-clamp-2 text-sm text-slate-600 dark:text-slate-400">
          {project.description}
        </p>
      )}

      <dl className="mt-3 flex gap-4 text-xs text-slate-500 dark:text-slate-400">
        <div>
          <dt className="inline">Requests: </dt>
          <dd className="inline font-medium text-slate-700 dark:text-slate-300">
            {project.counts.requests}
          </dd>
        </div>
        <div>
          <dt className="inline">Variables: </dt>
          <dd className="inline font-medium text-slate-700 dark:text-slate-300">
            {project.counts.variables}
          </dd>
        </div>
        <div>
          <dt className="inline">Environments: </dt>
          <dd className="inline font-medium text-slate-700 dark:text-slate-300">
            {project.counts.environments}
          </dd>
        </div>
        <div>
          <dt className="inline">Test cases: </dt>
          <dd className="inline font-medium text-slate-700 dark:text-slate-300">
            {project.counts.testCases}
          </dd>
        </div>
        <div>
          <dt className="inline">Stress configs: </dt>
          <dd className="inline font-medium text-slate-700 dark:text-slate-300">
            {project.counts.stressConfigurations}
          </dd>
        </div>
      </dl>

      <p className="mt-2 text-xs text-slate-400 dark:text-slate-500">
        Updated {formatTimestamp(project.updatedAt)}
      </p>

      <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
        <Button variant={isActive ? "secondary" : "primary"} onClick={onOpen}>
          {isActive ? "Opened" : "Open"}
        </Button>
        <Button variant="ghost" onClick={onRename}>
          Rename
        </Button>
        <Button variant="ghost" onClick={onDuplicate}>
          Duplicate
        </Button>
        <Button variant="ghost" onClick={onExport}>
          Export
        </Button>
        <Button
          variant="ghost"
          onClick={onDelete}
          className="text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950"
        >
          Delete
        </Button>
      </div>
    </article>
  );
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return "unknown";
  }
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}
