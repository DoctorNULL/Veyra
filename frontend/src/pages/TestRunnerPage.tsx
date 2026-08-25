import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AssertionResultsList } from "../components/AssertionResultsList";
import { Button } from "../components/Button";
import { MethodBadge } from "../components/MethodBadge";
import { useActiveProject } from "../stores/projectStore";
import { useRequestsStore } from "../stores/requestsStore";
import { useTestCasesStore } from "../stores/testCasesStore";
import { useTestRunsStore } from "../stores/testRunsStore";
import { toast } from "../stores/toastStore";
import type { MutationType } from "../models/testCase";
import { MUTATION_TYPE_LABELS } from "../models/testCase";
import type { TestRunDetail, AnalysisInsight } from "../models/testRun";

export function TestRunnerPage() {
  const activeProject = useActiveProject();
  const { testCases, load: loadTestCases } = useTestCasesStore();
  const { requests, load: loadRequests } = useRequestsStore();
  const { history, lastRun, selectedRun, running, loadHistory, runBatch, loadRun } = useTestRunsStore();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeTab, setActiveTab] = useState<"analysis" | "results">("analysis");
  const [resultFilter, setResultFilter] = useState<"all" | "passed" | "failed" | "crashed" | "mutated">("all");

  useEffect(() => {
    if (activeProject) {
      void loadTestCases(activeProject.slug);
      void loadRequests(activeProject.slug);
      void loadHistory(activeProject.slug);
    }
  }, [activeProject?.slug, loadTestCases, loadRequests, loadHistory]);

  if (!activeProject) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
        <p className="font-medium">No project open</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Open a project to run tests.</p>
        <Link
          to="/projects"
          className="mt-4 inline-block rounded-md bg-veyra-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-veyra-700"
        >
          Go to Projects
        </Link>
      </div>
    );
  }

  const enabledCases = testCases.filter((t) => t.enabled);
  const requestById = new Map(requests.map((r) => [r.id, r]));

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const selectAll = () => {
    setSelectedIds(new Set(enabledCases.map((t) => t.id)));
  };

  const selectNone = () => {
    setSelectedIds(new Set());
  };

  const selectByMutation = (type: "all_mutations" | "baseline") => {
    if (type === "all_mutations") {
      setSelectedIds(new Set(enabledCases.filter((t) => t.mutationType && t.mutationType !== "none").map((t) => t.id)));
    } else {
      setSelectedIds(new Set(enabledCases.filter((t) => !t.mutationType || t.mutationType === "none").map((t) => t.id)));
    }
  };

  const handleRun = async () => {
    if (selectedIds.size === 0) return;
    try {
      const run = await runBatch(activeProject.slug, [...selectedIds]);
      toast.success(`${run.passedCount}/${run.totalCount} passed`);
      setActiveTab("analysis");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not run tests");
    }
  };

  const currentRun: TestRunDetail | null = selectedRun || lastRun;
  const resultByTestCaseId = new Map((currentRun?.results ?? []).map((r) => [r.testCaseId, r]));

  // Filter test results if viewing results tab
  const filteredResults = (currentRun?.results ?? []).filter((r) => {
    if (resultFilter === "passed") return r.passed;
    if (resultFilter === "failed") return !r.passed;
    if (resultFilter === "crashed") return r.statusCode !== null && r.statusCode >= 500;
    if (resultFilter === "mutated") return r.mutationType && r.mutationType !== "none";
    return true;
  });

  return (
    <div className="space-y-8">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Test Runner & Analysis</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Execute baseline and mutation test suites with request body overrides and evaluate server resilience.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="primary" onClick={handleRun} disabled={selectedIds.size === 0 || running}>
            {running ? "Running…" : `Run selected (${selectedIds.size})`}
          </Button>
        </div>
      </header>

      {/* Analysis Dashboard (If a run is active or selected) */}
      {currentRun && (
        <section className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900/70">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5 dark:border-slate-800">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Run detail & Resilience Analysis
                </span>
                <span className="text-xs text-slate-400">
                  &bull; {new Date(currentRun.startedAt).toLocaleString()}
                </span>
              </div>
              <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
                {currentRun.analysis?.summaryText || `${currentRun.passedCount}/${currentRun.totalCount} test cases passed.`}
              </h2>
            </div>

            {/* Resilience Grade Badge */}
            {currentRun.analysis && (
              <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-2 dark:border-slate-700/80 dark:bg-slate-800/80">
                <div className="text-right">
                  <div className="text-[11px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                    Resilience Grade
                  </div>
                  <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Score: {currentRun.analysis.resilienceScore}/100
                  </div>
                </div>
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-lg text-lg font-black text-white shadow-sm ${
                    currentRun.analysis.resilienceGrade.startsWith("A")
                      ? "bg-emerald-600 dark:bg-emerald-500"
                      : currentRun.analysis.resilienceGrade === "B"
                        ? "bg-blue-600 dark:bg-blue-500"
                        : currentRun.analysis.resilienceGrade === "C"
                          ? "bg-amber-600 dark:bg-amber-500"
                          : "bg-red-600 dark:bg-red-500"
                  }`}
                >
                  {currentRun.analysis.resilienceGrade}
                </div>
              </div>
            )}
          </div>

          {/* Quick Metrics Bar */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200/80 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="text-[11px] font-medium uppercase text-slate-500 dark:text-slate-400">
                Pass / Total Cases
              </div>
              <div className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
                <span className="text-emerald-600 dark:text-emerald-400">{currentRun.passedCount}</span>
                <span className="text-sm font-normal text-slate-400"> / {currentRun.totalCount}</span>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200/80 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="text-[11px] font-medium uppercase text-slate-500 dark:text-slate-400">
                Server 500 Crashes
              </div>
              <div className="mt-1 text-xl font-bold">
                {currentRun.analysis?.crashed5xxCases ? (
                  <span className="text-red-600 dark:text-red-400">
                    {currentRun.analysis.crashed5xxCases} Crashes
                  </span>
                ) : (
                  <span className="text-emerald-600 dark:text-emerald-400">0 Crashes (Clean)</span>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200/80 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="text-[11px] font-medium uppercase text-slate-500 dark:text-slate-400">
                Median Latency (p50)
              </div>
              <div className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
                {currentRun.analysis?.latency.medianMs ?? 0}
                <span className="text-xs font-normal text-slate-400"> ms</span>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200/80 bg-slate-50/50 p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="text-[11px] font-medium uppercase text-slate-500 dark:text-slate-400">
                p90 Response Time
              </div>
              <div className="mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
                {currentRun.analysis?.latency.p90Ms ?? 0}
                <span className="text-xs font-normal text-slate-400"> ms</span>
              </div>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex border-b border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setActiveTab("analysis")}
              className={`border-b-2 px-4 py-2 text-xs font-semibold transition-colors ${
                activeTab === "analysis"
                  ? "border-veyra-600 text-veyra-600 dark:border-veyra-400 dark:text-veyra-400"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              📊 Resilience & Mutation Analysis
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("results")}
              className={`border-b-2 px-4 py-2 text-xs font-semibold transition-colors ${
                activeTab === "results"
                  ? "border-veyra-600 text-veyra-600 dark:border-veyra-400 dark:text-veyra-400"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              📋 Test Results Breakdown ({currentRun.results.length})
            </button>
          </div>

          {/* TAB 1: Analysis Details */}
          {activeTab === "analysis" && (
            <div className="space-y-6">
              {/* Mutation Strategy Breakdown */}
              {currentRun.analysis && currentRun.analysis.mutationBreakdown.length > 0 && (
                <div>
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Resilience Breakdown by Mutation Strategy
                  </h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {currentRun.analysis.mutationBreakdown.map((item) => (
                      <div
                        key={item.category}
                        className="rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            {item.label}
                          </span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {item.total} tests
                          </span>
                        </div>
                        <div className="mt-2.5 flex items-center justify-between text-xs">
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                            {item.passed} Passed
                          </span>
                          {item.failed > 0 && (
                            <span className="text-red-600 dark:text-red-400 font-medium">
                              {item.failed} Failed
                            </span>
                          )}
                          {item.crashed5xx > 0 && (
                            <span className="font-bold text-red-700 dark:text-red-300">
                              {item.crashed5xx} (500s)
                            </span>
                          )}
                        </div>
                        <div className="mt-2 text-[11px] text-slate-400">
                          Avg latency: <span className="font-medium text-slate-600 dark:text-slate-300">{item.avgLatencyMs}ms</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Status Code Distribution */}
              {currentRun.analysis && (
                <div>
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    HTTP Response Status Distribution
                  </h3>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                      2xx Success: <strong>{currentRun.analysis.statusDistribution.success2xx}</strong>
                    </span>
                    <span className="rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300">
                      4xx Validation/Client Error: <strong>{currentRun.analysis.statusDistribution.clientError4xx}</strong>
                    </span>
                    {currentRun.analysis.statusDistribution.serverError5xx > 0 && (
                      <span className="rounded-md border border-red-300 bg-red-50 px-2.5 py-1 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                        5xx Server Error: <strong>{currentRun.analysis.statusDistribution.serverError5xx}</strong>
                      </span>
                    )}
                    {currentRun.analysis.statusDistribution.networkErrors > 0 && (
                      <span className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300">
                        Network Errors: <strong>{currentRun.analysis.statusDistribution.networkErrors}</strong>
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Actionable Insights & Recommendations */}
              {currentRun.analysis && currentRun.analysis.insights.length > 0 && (
                <div>
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Actionable Insights & Recommendations
                  </h3>
                  <div className="space-y-3">
                    {currentRun.analysis.insights.map((insight: AnalysisInsight) => (
                      <div
                        key={insight.id}
                        className={`rounded-lg border p-3.5 text-xs leading-relaxed ${
                          insight.severity === "critical"
                            ? "border-red-300 bg-red-50/60 text-red-900 dark:border-red-900/80 dark:bg-red-950/30 dark:text-red-200"
                            : insight.severity === "warning"
                              ? "border-amber-300 bg-amber-50/60 text-amber-900 dark:border-amber-900/80 dark:bg-amber-950/30 dark:text-amber-200"
                              : insight.severity === "success"
                                ? "border-emerald-300 bg-emerald-50/60 text-emerald-900 dark:border-emerald-900/80 dark:bg-emerald-950/30 dark:text-emerald-200"
                                : "border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-200"
                        }`}
                      >
                        <div className="flex items-center gap-2 font-bold">
                          {insight.severity === "critical" && <span>🚨 CRITICAL</span>}
                          {insight.severity === "warning" && <span>⚠️ WARNING</span>}
                          {insight.severity === "success" && <span>✅ SUCCESS</span>}
                          {insight.severity === "info" && <span>ℹ️ INFO</span>}
                          <span>&bull;</span>
                          <span>{insight.title}</span>
                        </div>
                        <p className="mt-1">{insight.description}</p>
                        <div className="mt-2 font-medium opacity-90">
                          <strong>Remediation:</strong> {insight.recommendation}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Test Case Results */}
          {activeTab === "results" && (
            <div className="space-y-4">
              {/* Filter pills */}
              <div className="flex flex-wrap gap-2 text-xs">
                {(["all", "passed", "failed", "crashed", "mutated"] as const).map((filter) => (
                  <button
                    key={filter}
                    type="button"
                    onClick={() => setResultFilter(filter)}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      resultFilter === filter
                        ? "bg-veyra-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {filter === "all" && `All (${currentRun.results.length})`}
                    {filter === "passed" && `Passed (${currentRun.passedCount})`}
                    {filter === "failed" && `Failed (${currentRun.failedCount})`}
                    {filter === "crashed" && `500 Crashes (${currentRun.analysis?.crashed5xxCases ?? 0})`}
                    {filter === "mutated" && "Mutated Cases"}
                  </button>
                ))}
              </div>

              {/* Results List */}
              <div className="space-y-3">
                {filteredResults.map((result) => {
                  const req = requestById.get(result.requestId);
                  return (
                    <div
                      key={result.id}
                      className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {req && <MethodBadge method={req.method as never} />}
                          <span className="font-semibold text-sm text-slate-800 dark:text-slate-200">
                            {result.testCaseName}
                          </span>
                          {result.mutationType && result.mutationType !== "none" && (
                            <span className="rounded bg-veyra-100 px-1.5 py-0.5 text-[10px] font-semibold text-veyra-700 dark:bg-veyra-950 dark:text-veyra-300">
                              {MUTATION_TYPE_LABELS[result.mutationType as MutationType] || result.mutationType}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 text-xs">
                          {result.statusCode !== null && (
                            <span
                              className={`rounded px-1.5 py-0.5 font-mono font-semibold ${
                                result.statusCode >= 200 && result.statusCode < 300
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                  : result.statusCode >= 400 && result.statusCode < 500
                                    ? "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"
                                    : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                              }`}
                            >
                              HTTP {result.statusCode}
                            </span>
                          )}
                          {result.timingMs !== null && (
                            <span className="text-slate-400 font-mono">{result.timingMs}ms</span>
                          )}
                          <span
                            className={`font-semibold ${
                              result.passed
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-red-600 dark:text-red-400"
                            }`}
                          >
                            {result.passed ? "✓ Passed" : "✕ Failed"}
                          </span>
                        </div>
                      </div>

                      {result.errorMessage && (
                        <div className="mt-2 text-xs text-red-600 dark:text-red-400">
                          {result.errorMessage}
                        </div>
                      )}

                      {result.assertions.length > 0 && (
                        <div className="mt-3 pl-2">
                          <AssertionResultsList outcomes={result.assertions} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Test Case Selection & Execution Panel */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-slate-800 dark:text-slate-200">
            Available Test Cases ({enabledCases.length} enabled)
          </h2>
          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              onClick={selectAll}
              className="text-veyra-600 hover:underline dark:text-veyra-400"
            >
              Select all
            </button>
            <span>&bull;</span>
            <button
              type="button"
              onClick={selectNone}
              className="text-veyra-600 hover:underline dark:text-veyra-400"
            >
              Select none
            </button>
            <span>&bull;</span>
            <button
              type="button"
              onClick={() => selectByMutation("all_mutations")}
              className="text-veyra-600 hover:underline dark:text-veyra-400"
            >
              Select mutations only
            </button>
            <span>&bull;</span>
            <button
              type="button"
              onClick={() => selectByMutation("baseline")}
              className="text-veyra-600 hover:underline dark:text-veyra-400"
            >
              Select baseline only
            </button>
          </div>
        </div>

        {enabledCases.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No enabled test cases yet — create or auto-generate some on the Test Cases page first.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {enabledCases.map((testCase) => {
              const req = requestById.get(testCase.requestId);
              const result = resultByTestCaseId.get(testCase.id);
              const checked = selectedIds.has(testCase.id);

              return (
                <label
                  key={testCase.id}
                  className={`flex cursor-pointer items-center justify-between rounded-lg border p-3 transition-colors ${
                    checked
                      ? "border-veyra-500 bg-veyra-50/40 dark:border-veyra-500/50 dark:bg-veyra-950/20"
                      : "border-slate-200 bg-white hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:bg-slate-900"
                  }`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggle(testCase.id)}
                      className="h-4 w-4 rounded border-slate-300 accent-veyra-600"
                    />
                    {req && <MethodBadge method={req.method as never} />}
                    <div className="truncate">
                      <div className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {testCase.name}
                      </div>
                      <div className="truncate text-[11px] text-slate-400">
                        {req ? `${req.name} (${req.route})` : "Unknown request"}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {testCase.mutationType && testCase.mutationType !== "none" && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        {MUTATION_TYPE_LABELS[testCase.mutationType as MutationType] || testCase.mutationType}
                      </span>
                    )}
                    {result && (
                      <span
                        className={`text-xs font-semibold ${
                          result.passed
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-red-600 dark:text-red-400"
                        }`}
                      >
                        {result.passed ? "✓ passed" : "✕ failed"}
                      </span>
                    )}
                  </div>
                </label>
              );
            })}
          </div>
        )}
      </section>

      {/* Historical Runs */}
      <section className="mt-8">
        <h2 className="mb-3 text-base font-semibold text-slate-800 dark:text-slate-200">Execution History</h2>
        {history.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">No runs recorded yet.</p>
        ) : (
          <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 dark:bg-slate-900/80 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Date & Time</th>
                  <th className="px-4 py-2.5">Total Cases</th>
                  <th className="px-4 py-2.5">Passed</th>
                  <th className="px-4 py-2.5">Failed</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {history.map((run) => (
                  <tr
                    key={run.id}
                    className={`hover:bg-slate-50/50 dark:hover:bg-slate-900/30 ${
                      currentRun?.id === run.id ? "bg-veyra-50/40 dark:bg-veyra-950/20" : ""
                    }`}
                  >
                    <td className="px-4 py-2 text-xs">{new Date(run.startedAt).toLocaleString()}</td>
                    <td className="px-4 py-2 text-xs font-medium">{run.totalCount}</td>
                    <td className="px-4 py-2 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {run.passedCount}
                    </td>
                    <td className="px-4 py-2 text-xs font-semibold text-red-600 dark:text-red-400">
                      {run.failedCount}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <button
                        type="button"
                        onClick={() => void loadRun(activeProject.slug, run.id)}
                        className="text-xs font-semibold text-veyra-600 hover:underline dark:text-veyra-400"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
