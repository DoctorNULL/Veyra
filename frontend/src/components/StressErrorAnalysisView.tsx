import { useMemo, useState } from "react";
import type { StressErrorCategory, StressMetricsSnapshot, StressResultRow } from "../models/stressTest";
import { computeStressErrorAnalysis } from "../utils/stressErrorAnalysis";
import { StressErrorOverTimeChart } from "./StressErrorOverTimeChart";
import { StressErrorVsCountChart } from "./StressErrorVsCountChart";

interface StressErrorAnalysisViewProps {
  results: StressResultRow[];
  snapshots: StressMetricsSnapshot[];
  alertMaxErrorRate?: number | null;
}

export function StressErrorAnalysisView({
  results,
  snapshots,
  alertMaxErrorRate
}: StressErrorAnalysisViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<StressErrorCategory | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");

  const analysis = useMemo(() => {
    return computeStressErrorAnalysis(results, snapshots);
  }, [results, snapshots]);

  const filteredGroups = useMemo(() => {
    return analysis.errorGroups.filter((g) => {
      if (selectedCategory !== "all" && g.category !== selectedCategory) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const msg = (g.errorMessage || "").toLowerCase();
        const code = String(g.statusCode ?? "");
        const type = (g.errorType || "").toLowerCase();
        return msg.includes(q) || code.includes(q) || type.includes(q);
      }
      return true;
    });
  }, [analysis.errorGroups, selectedCategory, searchQuery]);

  const getCategoryBadgeClass = (category: StressErrorCategory) => {
    switch (category) {
      case "4xx":
        return "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border-amber-300 dark:border-amber-800";
      case "5xx":
        return "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300 border-rose-300 dark:border-rose-800";
      case "timeout":
        return "bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300 border-purple-300 dark:border-purple-800";
      case "network":
        return "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300 border-sky-300 dark:border-sky-800";
      default:
        return "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300 border-slate-300 dark:border-slate-700";
    }
  };

  const getCategoryLabel = (category: StressErrorCategory) => {
    switch (category) {
      case "4xx":
        return "4xx Client";
      case "5xx":
        return "5xx Server";
      case "timeout":
        return "Timeout";
      case "network":
        return "Network";
      default:
        return "Other";
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Metric Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <MetricCard
          label="Total Errors"
          value={analysis.totalErrors.toLocaleString()}
          subtext={`${analysis.errorRatePercent.toFixed(1)}% error rate`}
          highlight={analysis.totalErrors > 0 ? "danger" : "success"}
        />
        <MetricCard
          label="4xx Client Errors"
          value={analysis.clientErrorCount.toLocaleString()}
          subtext={
            analysis.totalErrors > 0
              ? `${((analysis.clientErrorCount / analysis.totalErrors) * 100).toFixed(0)}% of errors`
              : "0%"
          }
          highlight={analysis.clientErrorCount > 0 ? "warning" : "neutral"}
        />
        <MetricCard
          label="5xx Server Errors"
          value={analysis.serverErrorCount.toLocaleString()}
          subtext={
            analysis.totalErrors > 0
              ? `${((analysis.serverErrorCount / analysis.totalErrors) * 100).toFixed(0)}% of errors`
              : "0%"
          }
          highlight={analysis.serverErrorCount > 0 ? "danger" : "neutral"}
        />
        <MetricCard
          label="Timeouts"
          value={analysis.timeoutErrorCount.toLocaleString()}
          subtext={
            analysis.totalErrors > 0
              ? `${((analysis.timeoutErrorCount / analysis.totalErrors) * 100).toFixed(0)}% of errors`
              : "0%"
          }
          highlight={analysis.timeoutErrorCount > 0 ? "danger" : "neutral"}
        />
        <MetricCard
          label="Network Failures"
          value={analysis.networkErrorCount.toLocaleString()}
          subtext={
            analysis.totalErrors > 0
              ? `${((analysis.networkErrorCount / analysis.totalErrors) * 100).toFixed(0)}% of errors`
              : "0%"
          }
          highlight={analysis.networkErrorCount > 0 ? "danger" : "neutral"}
        />
        <MetricCard
          label="Breaking Point"
          value={
            analysis.breakingPointConcurrency !== null
              ? `${analysis.breakingPointConcurrency} VU`
              : "None"
          }
          subtext={
            analysis.firstErrorElapsedSec !== null
              ? `First error at ${Math.round(analysis.firstErrorElapsedSec)}s`
              : "No degradation"
          }
          highlight={analysis.breakingPointConcurrency !== null ? "warning" : "success"}
        />
      </div>

      {/* Diagnostics / Inflection Insight Banner */}
      {analysis.totalErrors > 0 && (
        <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 dark:border-rose-900/60 dark:bg-rose-950/20">
          <div className="flex items-start gap-3">
            <div className="rounded-lg bg-rose-100 p-2 text-rose-600 dark:bg-rose-900/50 dark:text-rose-400">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <div className="space-y-1">
              <h4 className="text-sm font-semibold text-rose-900 dark:text-rose-200">
                Stress Degradation Diagnostic
              </h4>
              <p className="text-xs text-rose-700 dark:text-rose-300">
                {analysis.breakingPointConcurrency !== null
                  ? `System began encountering errors at ${analysis.breakingPointConcurrency} concurrent workers (${Math.round(analysis.breakingPointRps || 0)} RPS). `
                  : "Errors were recorded during the stress run. "}
                {analysis.peakErrorElapsedSec !== null &&
                  `Peak error rate reached at second ${Math.round(analysis.peakErrorElapsedSec)}. `}
                {analysis.errorGroups.length > 0 &&
                  `Top failure signature: "${analysis.errorGroups[0].errorMessage}" accounting for ${analysis.errorGroups[0].percentageOfErrors.toFixed(1)}% of all failures.`}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Error Rate Over Time Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Error Rate & Volume Over Time
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Timeline of error rate percentage and error volume versus active concurrency
              </p>
            </div>
            <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-600 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
              {analysis.errorRatePercent.toFixed(1)}% Avg Error Rate
            </span>
          </div>
          <StressErrorOverTimeChart
            snapshots={snapshots}
            alertMaxErrorRate={alertMaxErrorRate}
          />
        </div>

        {/* Error vs Concurrency / Request Count Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Errors vs Concurrency Load (Breaking Point)
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Success vs error distribution and error rate across concurrency levels
              </p>
            </div>
            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-blue-600 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
              Load Scalability
            </span>
          </div>
          <StressErrorVsCountChart
            snapshots={snapshots}
            breakingPointConcurrency={analysis.breakingPointConcurrency}
          />
        </div>
      </div>

      {/* Distinct Root-Cause Error Log Table */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Distinct Error Signatures & Root-Cause Inspector ({analysis.errorGroups.length})
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Grouped breakdown of distinct error types, status codes, frequency, and impact
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Category Filter Pills */}
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(["all", "5xx", "4xx", "timeout", "network"] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    selectedCategory === cat
                      ? "bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  {cat === "all" ? "All" : getCategoryLabel(cat)}
                </button>
              ))}
            </div>

            {/* Search filter input */}
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter errors..."
              className="rounded-md border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            />
          </div>
        </div>

        {analysis.errorGroups.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <div className="rounded-full bg-emerald-100 p-3 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400 mb-2">
              <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
              No Errors Recorded
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              100% of dispatched requests succeeded within timeout boundaries.
            </p>
          </div>
        ) : filteredGroups.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No errors match the selected filter.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="pb-2 pl-2">Category</th>
                  <th className="pb-2">HTTP / Type</th>
                  <th className="pb-2">Error Message / Root Cause</th>
                  <th className="pb-2 text-right">Count</th>
                  <th className="pb-2 text-right pr-2">% of Errors</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredGroups.map((group, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="py-2.5 pl-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${getCategoryBadgeClass(
                          group.category
                        )}`}
                      >
                        {getCategoryLabel(group.category)}
                      </span>
                    </td>
                    <td className="py-2.5 font-mono text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                      {group.statusCode ? `HTTP ${group.statusCode}` : group.errorType || "—"}
                    </td>
                    <td className="py-2.5 max-w-md font-mono text-[11px] text-slate-600 dark:text-slate-300 truncate" title={group.errorMessage}>
                      {group.errorMessage}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-slate-800 dark:text-slate-200">
                      {group.count.toLocaleString()}
                    </td>
                    <td className="py-2.5 text-right pr-2">
                      <div className="inline-flex items-center gap-2">
                        <div className="h-1.5 w-14 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                          <div
                            className="h-full bg-rose-500 rounded-full"
                            style={{ width: `${Math.min(100, Math.max(5, group.percentageOfErrors))}%` }}
                          />
                        </div>
                        <span className="font-semibold text-slate-700 dark:text-slate-300 w-10 text-right">
                          {group.percentageOfErrors.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function MetricCard({
  label,
  value,
  subtext,
  highlight = "neutral"
}: {
  label: string;
  value: string;
  subtext: string;
  highlight?: "neutral" | "danger" | "warning" | "success";
}) {
  const getColors = () => {
    switch (highlight) {
      case "danger":
        return "border-rose-200 bg-rose-50/40 text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/20 dark:text-rose-200";
      case "warning":
        return "border-amber-200 bg-amber-50/40 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200";
      case "success":
        return "border-emerald-200 bg-emerald-50/40 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/20 dark:text-emerald-200";
      default:
        return "border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200";
    }
  };

  return (
    <div className={`rounded-xl border p-3 shadow-sm ${getColors()}`}>
      <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        {label}
      </div>
      <div className="mt-1 text-xl font-bold">{value}</div>
      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">{subtext}</div>
    </div>
  );
}
