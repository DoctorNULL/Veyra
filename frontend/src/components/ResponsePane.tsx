import { useState } from "react";
import type { CookieChange, ExecuteResult } from "../models/request";

interface ResponsePaneProps {
  result: ExecuteResult | null;
  loading: boolean;
}

const ERROR_LABELS: Record<string, string> = {
  invalid_url: "Invalid URL",
  dns: "DNS lookup failed",
  connection: "Connection failed",
  tls: "TLS error",
  timeout: "Timed out",
  unknown: "Request failed"
};

function statusColor(statusCode: number): string {
  if (statusCode >= 500) return "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300";
  if (statusCode >= 400) return "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300";
  if (statusCode >= 300) return "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300";
  return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300";
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function prettyPrint(body: string): string {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

export function ResponsePane({ result, loading }: ResponsePaneProps) {
  const [tab, setTab] = useState<"body" | "headers">("body");

  if (loading) {
    return <p className="text-sm text-slate-500 dark:text-slate-400">Sending…</p>;
  }

  if (!result) {
    return (
      <p className="text-sm text-slate-500 dark:text-slate-400">Send the request to see the response here.</p>
    );
  }

  if (!result.ok) {
    return (
      <div className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm dark:border-red-900 dark:bg-red-950">
        <p className="font-medium text-red-800 dark:text-red-300">
          {ERROR_LABELS[result.error?.type ?? "unknown"]}
        </p>
        <p className="mt-1 text-red-700 dark:text-red-400">{result.error?.message}</p>
        {result.timingMs !== undefined && (
          <p className="mt-2 text-xs text-red-600 dark:text-red-500">
            Failed after {Math.round(result.timingMs)} ms
          </p>
        )}
      </div>
    );
  }

  const response = result.response!;

  return (
    <div>
      {result.tlsVerified === false && (
        <div className="mb-3 flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-300">
          <span>⚠</span>
          <span>TLS certificate verification disabled for this request</span>
        </div>
      )}
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm">
        <span className={`rounded-full px-2.5 py-0.5 font-semibold ${statusColor(response.statusCode)}`}>
          {response.statusCode} {response.statusText}
        </span>
        <span className="text-slate-500 dark:text-slate-400">
          {result.timingMs !== undefined ? `${Math.round(result.timingMs)} ms` : ""}
        </span>
        <span className="text-slate-500 dark:text-slate-400">{formatBytes(response.bodySize)}</span>
      </div>

      <div className="mb-2 flex gap-1">
        <button
          type="button"
          onClick={() => setTab("body")}
          className={`rounded-md px-2.5 py-1 text-xs font-medium ${tab === "body" ? "bg-veyra-600 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}
        >
          Body
        </button>
        <button
          type="button"
          onClick={() => setTab("headers")}
          className={`rounded-md px-2.5 py-1 text-xs font-medium ${tab === "headers" ? "bg-veyra-600 text-white" : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"}`}
        >
          Headers ({Object.keys(response.headers).length})
        </button>
      </div>

      {tab === "body" ? (
        <pre className="max-h-96 overflow-auto rounded-md bg-slate-100 p-3 font-mono text-xs dark:bg-slate-900">
          {response.body ? prettyPrint(response.body) : "(empty body)"}
        </pre>
      ) : (
        <dl className="max-h-96 space-y-1 overflow-auto rounded-md bg-slate-100 p-3 font-mono text-xs dark:bg-slate-900">
          {Object.entries(response.headers).map(([name, value]) => (
            <div key={name} className="flex gap-2">
              <dt className="text-slate-500 dark:text-slate-400">{name}:</dt>
              <dd className="break-all">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {result.authRetry?.attempted && (
        <div className="mt-4">
          <h4 className="mb-1.5 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">Auth</h4>
          {result.authRetry.succeeded ? (
            <p className="flex items-center gap-1.5 text-xs">
              <span className="text-emerald-600 dark:text-emerald-400">🔁</span>
              <span>
                Refreshed via <span className="font-mono">{result.authRetry.strategy}</span>, request retried
              </span>
            </p>
          ) : (
            <p className="flex items-center gap-1.5 text-xs">
              <span className="text-red-600 dark:text-red-400">✕</span>
              <span>Reauthentication failed — showing the original 401</span>
            </p>
          )}
        </div>
      )}

      {result.cookiesCaptured && result.cookiesCaptured.length > 0 && (
        <div className="mt-4">
          <h4 className="mb-1.5 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
            Cookies captured
          </h4>
          <ul className="space-y-1 text-xs">
            {result.cookiesCaptured.map((cookie) => (
              <li key={`${cookie.name}-${cookie.domain}`} className="flex items-center gap-1.5">
                <span className="text-emerald-600 dark:text-emerald-400">✓</span>
                <span className="font-mono">{cookie.name}</span>
                <span className="text-slate-500 dark:text-slate-400">({cookie.domain})</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.cookieChanges && result.cookieChanges.length > 0 && (
        <div className="mt-4">
          <h4 className="mb-1.5 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
            Cookie Changes
          </h4>
          <ul className="space-y-1 text-xs">
            {result.cookieChanges.map((change, i) => (
              <CookieChangeRow key={i} change={change} />
            ))}
          </ul>
        </div>
      )}

      {result.extracted && result.extracted.length > 0 && (
        <div className="mt-4">
          <h4 className="mb-1.5 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
            Extraction
          </h4>
          <ul className="space-y-1 text-xs">
            {result.extracted.map((outcome) => (
              <li key={outcome.variableName} className="flex items-center gap-1.5">
                {outcome.error ? (
                  <>
                    <span className="text-red-600 dark:text-red-400">✕</span>
                    <span className="font-mono">${outcome.variableName}$</span>
                    <span className="text-slate-500 dark:text-slate-400">— {outcome.error}</span>
                  </>
                ) : (
                  <>
                    <span className="text-emerald-600 dark:text-emerald-400">✓</span>
                    <span className="font-mono">${outcome.variableName}$</span>
                    <span className="text-slate-500 dark:text-slate-400">= {outcome.value}</span>
                  </>
                )}
              </li>
            ))}
            </ul>
        </div>
      )}
    </div>
  );
}

const CHANGE_ACTION_ICONS: Record<string, { icon: string; color: string; label: string }> = {
  added:   { icon: "+", color: "text-emerald-600 dark:text-emerald-400", label: "Added" },
  updated: { icon: "↺", color: "text-sky-600 dark:text-sky-400",     label: "Updated" },
  deleted: { icon: "−", color: "text-red-600 dark:text-red-400",     label: "Deleted" },
  expired: { icon: "⌛", color: "text-slate-500 dark:text-slate-400",  label: "Expired" },
  ignored: { icon: "✕", color: "text-amber-600 dark:text-amber-400",  label: "Ignored" }
};

function CookieChangeRow({ change }: { change: CookieChange }) {
  const meta = CHANGE_ACTION_ICONS[change.action] ?? CHANGE_ACTION_ICONS.ignored;
  return (
    <li className="flex items-start gap-1.5">
      <span className={`shrink-0 font-bold ${meta.color}`}>{meta.icon}</span>
      <span>
        <span className="font-mono">{change.name}</span>
        {change.domain && <span className="text-slate-500 dark:text-slate-400"> ({change.domain})</span>}
        <span className={`ml-1.5 ${meta.color}`}>{meta.label}</span>
        {change.reason && (
          <span className="ml-1.5 text-slate-500 dark:text-slate-400">— {change.reason}</span>
        )}
      </span>
    </li>
  );
}
