import type { HttpMethod } from "../models/request";

const METHOD_STYLES: Record<HttpMethod, string> = {
  GET: "text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
  POST: "text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/20",
  PUT: "text-sky-700 dark:text-sky-400 bg-sky-500/10 border-sky-500/20",
  PATCH: "text-violet-700 dark:text-violet-400 bg-violet-500/10 border-violet-500/20",
  DELETE: "text-red-700 dark:text-red-400 bg-red-500/10 border-red-500/20",
  HEAD: "text-slate-600 dark:text-slate-400 bg-slate-500/10 border-slate-500/20",
  OPTIONS: "text-slate-600 dark:text-slate-400 bg-slate-500/10 border-slate-500/20"
};

export function MethodBadge({ method, className = "" }: { method: HttpMethod; className?: string }) {
  const styles = METHOD_STYLES[method] || "text-slate-600 dark:text-slate-400 bg-slate-500/10 border-slate-500/20";
  return (
    <span
      className={`inline-flex items-center justify-center rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tracking-tight border ${styles} ${className}`}
    >
      {method}
    </span>
  );
}

