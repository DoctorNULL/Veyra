import { useState, useMemo } from "react";
import type { ExecuteResult, RequestDefinition } from "../models/request";
import { MethodBadge } from "./MethodBadge";
import { ResponsePane } from "./ResponsePane";
import { formatBytes, formatDuration } from "../utils/formatters";

interface RequestAnalysisCenterProps {
  result: ExecuteResult | null;
  request: RequestDefinition | null;
}

type TabType =
  | "response"
  | "analysis"
  | "timeline"
  | "headers"
  | "cookies"
  | "auth"
  | "variables"
  | "network"
  | "debugging";

export function RequestAnalysisCenter({ result, request }: RequestAnalysisCenterProps) {
  const [activeTab, setActiveTab] = useState<TabType>("response");
  const [headerSearch, setHeaderSearch] = useState("");
  const [copied, setCopied] = useState(false);

  const formattedJson = useMemo(() => {
    if (!result?.response?.body) return null;
    try {
      return JSON.stringify(JSON.parse(result.response.body), null, 2);
    } catch {
      return null;
    }
  }, [result?.response?.body]);

  const reqHeadersEntries = useMemo((): Array<[string, string]> => {
    const raw = result?.request?.headers;
    if (!raw) return [];
    if (Array.isArray(raw)) {
      return raw.map((h: { name?: string; value?: string }) => [String(h.name || ""), String(h.value || "")]);
    }
    if (typeof raw === "object") {
      return Object.entries(raw).map(([k, v]) => [k, String(v)]);
    }
    return [];
  }, [result?.request?.headers]);

  const respHeadersEntries = useMemo((): Array<[string, string]> => {
    const raw = result?.response?.headers;
    if (!raw) return [];
    if (Array.isArray(raw)) {
      return raw.map((h: { name?: string; value?: string }) => [String(h.name || ""), String(h.value || "")]);
    }
    if (typeof raw === "object") {
      return Object.entries(raw).map(([k, v]) => [k, String(v)]);
    }
    return [];
  }, [result?.response?.headers]);

  const filteredReqHeaders = useMemo(() => {
    if (!headerSearch.trim()) return reqHeadersEntries;
    const q = headerSearch.toLowerCase();
    return reqHeadersEntries.filter(([k, v]) => k.toLowerCase().includes(q) || v.toLowerCase().includes(q));
  }, [reqHeadersEntries, headerSearch]);

  const filteredRespHeaders = useMemo(() => {
    if (!headerSearch.trim()) return respHeadersEntries;
    const q = headerSearch.toLowerCase();
    return respHeadersEntries.filter(([k, v]) => k.toLowerCase().includes(q) || v.toLowerCase().includes(q));
  }, [respHeadersEntries, headerSearch]);

  if (!result) {
    return (
      <div className="flex h-full min-h-[350px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-8 text-center dark:border-slate-800">
        <span className="text-3xl mb-2">⚡</span>
        <div className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          Ready to Execute & Analyze
        </div>
        <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
          Click "Send" above to dispatch this request and inspect the complete lifecycle transformation, timeline, performance SLA, and security audit.
        </p>
      </div>
    );
  }

  const handleCopyResponseBody = () => {
    if (!result.response?.body) return;
    void navigator.clipboard?.writeText?.(result.response.body);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const statusCode = result.response?.statusCode;
  const is2xx = statusCode && statusCode >= 200 && statusCode < 300;
  const is3xx = statusCode && statusCode >= 300 && statusCode < 400;
  const is4xx = statusCode && statusCode >= 400 && statusCode < 500;
  const is5xx = statusCode && statusCode >= 500;

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
      {/* Response & Status Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex items-center gap-3">
          {statusCode ? (
            <span
              className={`rounded-md px-2.5 py-1 text-xs font-bold ${
                is2xx
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                  : is3xx
                  ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                  : is4xx
                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                  : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
              }`}
            >
              HTTP {statusCode} {result.response?.statusText || ""}
            </span>
          ) : (
            <span className="rounded-md bg-red-100 px-2.5 py-1 text-xs font-bold text-red-800 dark:bg-red-950 dark:text-red-300">
              DISPATCH ERROR
            </span>
          )}

          {result.timingMs !== undefined && (
            <span className="text-xs font-mono text-slate-600 dark:text-slate-400">
              ⏱️ {formatDuration(result.timingMs)}
            </span>
          )}

          {result.response?.bodySize !== undefined && (
            <span className="text-xs font-mono text-slate-600 dark:text-slate-400">
              📦 {formatBytes(result.response.bodySize)}
            </span>
          )}

          {result.tlsVerified !== undefined && (
            <span
              className={`text-[11px] font-medium ${
                result.tlsVerified
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-amber-600 dark:text-amber-400"
              }`}
            >
              {result.tlsVerified ? "🔒 TLS Verified" : "⚠️ TLS Insecure"}
            </span>
          )}
        </div>

        {/* Quick Action buttons */}
        <div className="flex items-center gap-2">
          {result.response?.body && (
            <button
              type="button"
              onClick={handleCopyResponseBody}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              {copied ? "✓ Copied!" : "📋 Copy Response"}
            </button>
          )}
        </div>
      </div>

      {/* Analysis Tabs Navigation */}
      <div className="flex overflow-x-auto border-b border-slate-200 bg-slate-100/50 px-2 dark:border-slate-800 dark:bg-slate-950/50 scrollbar-thin">
        {[
          { id: "response", label: "⚡ Response", badge: result.response ? "Body" : undefined },
          { id: "analysis", label: "🔍 Request Analysis", badge: "Matrix" },
          { id: "timeline", label: "⏱️ Timeline", badge: result.timeline?.length },
          { id: "headers", label: "📑 Headers", badge: `${reqHeadersEntries.length}/${respHeadersEntries.length}` },
          { id: "cookies", label: "🍪 Cookies", badge: result.cookiesCaptured?.length || result.cookieChanges?.length },
          { id: "auth", label: "🔐 Auth", badge: result.authRetry ? "Retried" : undefined },
          { id: "variables", label: "🏷️ Variables", badge: result.request.variablesResolved?.length },
          { id: "network", label: "🌐 Network", badge: result.request.protocol },
          { id: "debugging", label: "⚠️ Debugging", badge: !result.ok || is4xx || is5xx ? "Attention" : undefined }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as TabType)}
            className={`flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
              activeTab === tab.id
                ? "border-veyra-600 text-veyra-600 dark:border-veyra-400 dark:text-veyra-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span className="rounded-full bg-slate-200/80 px-1.5 py-0.2 text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {tab.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Tab Contents */}
      <div className="p-4 overflow-y-auto max-h-[550px] min-h-[300px]">
        {/* 1. RESPONSE TAB */}
        {activeTab === "response" && (
          <div className="space-y-3">
            <ResponsePane result={result} loading={false} />
          </div>
        )}

        {/* 2. REQUEST ANALYSIS MATRIX TAB */}
        {activeTab === "analysis" && (
          <div className="space-y-5">
            {/* Transformation Matrix */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                Request URL Transformation Matrix
              </h4>
              <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    <tr className="bg-slate-50/50 dark:bg-slate-900/50">
                      <td className="w-36 px-3 py-2 font-semibold text-slate-600 dark:text-slate-400">
                        Original Template
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-800 dark:text-slate-200 break-all">
                        {result.request.originalUrl || `${request?.baseUrl}${request?.route}`}
                      </td>
                    </tr>
                    <tr className="bg-emerald-50/30 dark:bg-emerald-950/20">
                      <td className="px-3 py-2 font-semibold text-emerald-800 dark:text-emerald-400">
                        Final Resolved URL
                      </td>
                      <td className="px-3 py-2 font-mono font-bold text-emerald-700 dark:text-emerald-300 break-all">
                        {result.request.resolvedUrl || result.request.url}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Resolved Protocol & Address Matrix */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                Dispatched Request Parameters
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Method</div>
                  <div className="font-bold text-slate-800 dark:text-slate-200 mt-0.5 font-mono">
                    {result.request.method}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Protocol</div>
                  <div className="font-bold text-slate-800 dark:text-slate-200 mt-0.5 font-mono">
                    {result.request.protocol || "HTTPS"}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Host / Port</div>
                  <div className="font-bold text-slate-800 dark:text-slate-200 mt-0.5 font-mono truncate">
                    {result.request.host || "api.example.com"}:{result.request.port || "443"}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-2.5 dark:border-slate-800 dark:bg-slate-950">
                  <div className="text-[10px] text-slate-400 uppercase font-semibold">Content-Length</div>
                  <div className="font-bold text-slate-800 dark:text-slate-200 mt-0.5 font-mono">
                    {result.request.contentLength !== undefined ? formatBytes(result.request.contentLength) : "0 B"}
                  </div>
                </div>
              </div>
            </div>

            {/* Performance & SLA Audit */}
            {result.performanceAudit && (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                  Performance & SLA Compliance
                </h4>
                <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-600 dark:text-slate-400">
                      Actual Round-Trip: <strong className="font-mono text-slate-900 dark:text-slate-100">{result.performanceAudit.actualTimingMs}ms</strong>
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 font-semibold text-[11px] ${
                        result.performanceAudit.slaPassed
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                      }`}
                    >
                      {result.performanceAudit.slaPassed
                        ? `✓ Met SLA (< ${result.performanceAudit.expectedSlaMs}ms)`
                        : `✕ SLA Violated (> ${result.performanceAudit.expectedSlaMs}ms)`}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Security Audit */}
            {result.securityAudit && (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                  Security & Quality Audit (Score: {result.securityAudit.score}/100)
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div className="flex items-center gap-2 rounded border border-slate-200 p-2 dark:border-slate-800">
                    <span>{result.securityAudit.isTlsEncrypted ? "✅" : "❌"}</span>
                    <span>HTTPS Encryption</span>
                  </div>
                  <div className="flex items-center gap-2 rounded border border-slate-200 p-2 dark:border-slate-800">
                    <span>{result.securityAudit.hasHsts ? "✅" : "⚠️"}</span>
                    <span>HSTS Header</span>
                  </div>
                  <div className="flex items-center gap-2 rounded border border-slate-200 p-2 dark:border-slate-800">
                    <span>{result.securityAudit.hasCsp ? "✅" : "⚠️"}</span>
                    <span>Content-Security-Policy</span>
                  </div>
                  <div className="flex items-center gap-2 rounded border border-slate-200 p-2 dark:border-slate-800">
                    <span>{result.securityAudit.hasContentTypeOptions ? "✅" : "⚠️"}</span>
                    <span>X-Content-Type-Options</span>
                  </div>
                  <div className="flex items-center gap-2 rounded border border-slate-200 p-2 dark:border-slate-800">
                    <span>{result.securityAudit.hasXFrameOptions ? "✅" : "⚠️"}</span>
                    <span>X-Frame-Options</span>
                  </div>
                  <div className="flex items-center gap-2 rounded border border-slate-200 p-2 dark:border-slate-800">
                    <span>{result.securityAudit.hasCors ? "🌐" : "🔒"}</span>
                    <span className="truncate">CORS: {result.securityAudit.corsOrigin || "Restricted"}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3. TIMELINE TAB */}
        {activeTab === "timeline" && (
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
              Waterfall Execution Timeline
            </h4>
            <div className="space-y-2.5">
              {(result.timeline || []).map((step, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-950 shadow-sm"
                >
                  <span
                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      step.status === "success"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                        : step.status === "warning"
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                        : step.status === "error"
                        ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                        : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-bold text-slate-900 dark:text-slate-100">
                        {step.title}
                      </div>
                      {step.durationMs !== undefined && (
                        <span className="font-mono text-[11px] text-slate-400">
                          {formatDuration(step.durationMs)}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-slate-600 dark:text-slate-400">
                      {step.description}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. HEADERS TAB */}
        {activeTab === "headers" && (
          <div className="space-y-4">
            <input
              type="search"
              placeholder="Filter headers by name or value..."
              value={headerSearch}
              onChange={(e) => setHeaderSearch(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Request Headers */}
              <div>
                <h5 className="text-xs font-bold uppercase text-slate-500 mb-2">
                  Request Headers ({filteredReqHeaders.length})
                </h5>
                <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredReqHeaders.map(([k, v]) => (
                        <tr key={k} className="hover:bg-slate-50 dark:hover:bg-slate-900">
                          <td className="px-2.5 py-1.5 font-mono font-semibold text-slate-700 dark:text-slate-300 w-36">
                            {k}
                          </td>
                          <td className="px-2.5 py-1.5 font-mono text-slate-600 dark:text-slate-400 break-all">
                            {v}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Response Headers */}
              <div>
                <h5 className="text-xs font-bold uppercase text-slate-500 mb-2">
                  Response Headers ({filteredRespHeaders.length})
                </h5>
                <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredRespHeaders.map(([k, v]) => (
                        <tr key={k} className="hover:bg-slate-50 dark:hover:bg-slate-900">
                          <td className="px-2.5 py-1.5 font-mono font-semibold text-slate-700 dark:text-slate-300 w-36">
                            {k}
                          </td>
                          <td className="px-2.5 py-1.5 font-mono text-slate-600 dark:text-slate-400 break-all">
                            {v}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 5. COOKIES TAB */}
        {activeTab === "cookies" && (
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Captured & Applied Jar Cookies
            </h4>
            {result.cookieChanges && result.cookieChanges.length > 0 ? (
              <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 dark:bg-slate-900">
                    <tr>
                      <th className="px-3 py-2">Cookie Name</th>
                      <th className="px-3 py-2">Domain</th>
                      <th className="px-3 py-2">Action</th>
                      <th className="px-3 py-2">Status / Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {result.cookieChanges.map((change, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2 font-mono font-semibold">{change.name}</td>
                        <td className="px-3 py-2 font-mono text-slate-500">{change.domain || "*"}</td>
                        <td className="px-3 py-2 font-semibold">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] ${
                              change.action === "added"
                                ? "bg-emerald-100 text-emerald-800"
                                : change.action === "updated"
                                ? "bg-blue-100 text-blue-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {change.action}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-slate-500">{change.reason || "Stored in project cookie jar"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-slate-500">No cookies were captured or modified by this response.</p>
            )}
          </div>
        )}

        {/* 6. AUTHENTICATION TAB */}
        {activeTab === "auth" && (
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Authentication Lifecycle Details
            </h4>
            {result.authRetry ? (
              <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3 text-xs dark:border-blue-900 dark:bg-blue-950/30">
                <div className="font-bold text-blue-900 dark:text-blue-200">
                  Automatic Reauthentication Triggered & Retried
                </div>
                <div className="mt-1 text-blue-700 dark:text-blue-300">
                  Strategy: <strong>{result.authRetry.strategy || "refresh"}</strong> &bull; Result:{" "}
                  {result.authRetry.succeeded ? "Succeeded (200 OK after token refresh)" : "Failed"}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Standard authentication credentials dispatched without retry.</p>
            )}
          </div>
        )}

        {/* 7. VARIABLES TAB */}
        {activeTab === "variables" && (
          <div className="space-y-4">
            <div>
              <h5 className="text-xs font-bold uppercase text-slate-500 mb-2">
                Resolved Dynamic Variables ({result.request.variablesResolved?.length || 0})
              </h5>
              {result.request.variablesResolved && result.request.variablesResolved.length > 0 ? (
                <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {result.request.variablesResolved.map((v, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2 font-mono font-semibold text-slate-700 dark:text-slate-300 w-44">
                            {v.name} ({v.original})
                          </td>
                          <td className="px-3 py-2 font-mono text-emerald-600 dark:text-emerald-400 break-all font-bold">
                            {v.resolved}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-slate-500">No dynamic variable tokens found in this request.</p>
              )}
            </div>

            {/* Extracted Variables */}
            {result.extracted && result.extracted.length > 0 && (
              <div>
                <h5 className="text-xs font-bold uppercase text-slate-500 mb-2">
                  Variables Extracted From Response ({result.extracted.length})
                </h5>
                <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {result.extracted.map((ext, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2 font-mono font-semibold text-slate-700 dark:text-slate-300 w-44">
                            {ext.variableName}
                          </td>
                          <td className="px-3 py-2 font-mono text-blue-600 dark:text-blue-400">
                            {ext.value ?? ext.error}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 8. NETWORK & TLS TAB */}
        {activeTab === "network" && (
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Connection & Transport Security
            </h4>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">Protocol Version</div>
                <div className="font-bold text-slate-800 dark:text-slate-200 mt-1 font-mono">
                  {result.request.protocol || "HTTP/1.1"}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950">
                <div className="text-[10px] text-slate-400 uppercase font-semibold">TLS Verification Status</div>
                <div className="font-bold text-emerald-600 dark:text-emerald-400 mt-1">
                  {result.tlsVerified ? "Verified (Strict Certificate Check)" : "Disabled (Insecure / Self-Signed Allowed)"}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 9. DEBUGGING TAB */}
        {activeTab === "debugging" && (
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Diagnostics & Status Explanation
            </h4>
            {statusCode ? (
              <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-950 space-y-2">
                <div className="font-bold text-slate-900 dark:text-slate-100">
                  HTTP {statusCode} Definition:
                </div>
                <p className="text-slate-600 dark:text-slate-400">
                  {is2xx
                    ? "2xx Success: The server successfully received, understood, and accepted the request."
                    : is4xx
                    ? "4xx Client Error: The request contains invalid syntax, missing parameters, or cannot be fulfilled."
                    : is5xx
                    ? "5xx Server Error: The server failed to fulfill an apparently valid request due to an unhandled exception or crash."
                    : "Standard HTTP response returned by endpoint."}
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                <div className="font-bold">Network Diagnosis:</div>
                <p className="mt-1">{result.error?.message}</p>
                <div className="mt-2 text-[11px]">
                  Suggestion: Verify that the target server is running, the host/port are correct, and CORS/TLS certificates are properly configured.
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
