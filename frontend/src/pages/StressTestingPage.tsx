import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "../components/Button";
import { LatencyHistogram } from "../components/LatencyHistogram";
import { RpsLatencyChart } from "../components/RpsLatencyChart";
import { StressConfigEditor } from "../components/StressConfigEditor";
import { StressErrorAnalysisView } from "../components/StressErrorAnalysisView";
import { apiClient } from "../services/api";
import { stressRunsApi } from "../services/stressRunsApi";
import { useActiveProject } from "../stores/projectStore";
import { useRequestsStore } from "../stores/requestsStore";
import { useStressConfigsStore } from "../stores/stressConfigsStore";
import { useStressRunsStore } from "../stores/stressRunsStore";
import { toast } from "../stores/toastStore";
import { emptyStressConfig, type StressResultRow } from "../models/stressTest";

export function StressTestingPage() {
  const activeProject = useActiveProject();
  const { stressConfigs, load: loadConfigs, createConfig, saveConfig, deleteConfig } = useStressConfigsStore();
  const { requests, load: loadRequests } = useRequestsStore();
  const { history, activeRun, snapshots, selectedRun, loadHistory, startRun, stopRun, loadRun, closeLiveRun } =
    useStressRunsStore();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeResults, setActiveResults] = useState<StressResultRow[]>([]);
  const [historyResults, setHistoryResults] = useState<StressResultRow[]>([]);
  const [activeTab, setActiveTab] = useState<"overview" | "errors">("overview");
  const [historyTab, setHistoryTab] = useState<"overview" | "errors">("overview");

  useEffect(() => {
    if (activeProject) {
      void loadConfigs(activeProject.slug);
      void loadRequests(activeProject.slug);
      void loadHistory(activeProject.slug);
    }
  }, [activeProject?.slug, loadConfigs, loadRequests, loadHistory]);

  useEffect(() => {
    if (!selectedId && stressConfigs.length > 0) {
      setSelectedId(stressConfigs[0].id);
    }
  }, [stressConfigs, selectedId]);

  useEffect(() => () => closeLiveRun(), [closeLiveRun]);

  useEffect(() => {
    if (activeProject && activeRun && activeRun.status !== "running" && activeRun.totalCount > 0) {
      apiClient
        .get<StressResultRow[]>(stressRunsApi.resultsJsonUrl(activeProject.slug, activeRun.id))
        .then(setActiveResults)
        .catch(() => setActiveResults([]));
    }
  }, [activeProject, activeRun?.id, activeRun?.status, activeRun?.totalCount]);

  useEffect(() => {
    if (activeProject && selectedRun) {
      apiClient
        .get<StressResultRow[]>(stressRunsApi.resultsJsonUrl(activeProject.slug, selectedRun.id))
        .then(setHistoryResults)
        .catch(() => setHistoryResults([]));
    }
  }, [activeProject, selectedRun?.id]);

  if (!activeProject) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
        <p className="font-medium">No project open</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Open a project to run stress tests.</p>
        <Link
          to="/projects"
          className="mt-4 inline-block rounded-md bg-veyra-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-veyra-700"
        >
          Go to Projects
        </Link>
      </div>
    );
  }

  if (requests.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
        <p className="font-medium">No requests yet</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Create a request on the Requests page before defining a stress test for it.
        </p>
      </div>
    );
  }

  const handleCreate = async (requestId: string) => {
    const name = window.prompt("Stress config name");
    if (!name?.trim()) return;
    try {
      const created = await createConfig({ ...emptyStressConfig(requestId), name: name.trim() });
      setSelectedId(created.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create stress config");
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!window.confirm(`Delete "${name}"?`)) return;
    try {
      await deleteConfig(id);
      if (selectedId === id) setSelectedId(null);
      toast.success(`Deleted "${name}"`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete stress config");
    }
  };

  const handleStart = async (config: (typeof stressConfigs)[number]) => {
    setActiveResults([]);
    try {
      await startRun(activeProject.slug, config.id, config);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start run");
    }
  };

  const handleStop = async () => {
    if (!activeRun) return;
    try {
      await stopRun(activeProject.slug, activeRun.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not stop run");
    }
  };

  const selected = stressConfigs.find((c) => c.id === selectedId) ?? null;
  const isRunning = activeRun?.status === "running";

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">Stress Testing</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Configure load, ramp, and spike patterns against a request, run them, and watch live throughput,
          latency, and in-depth error analytics.
        </p>
      </header>

      <div className="flex gap-6">
        <div className="w-72 shrink-0 space-y-4">
          {requests.map((request) => {
            const configs = stressConfigs.filter((c) => c.requestId === request.id);
            return (
              <div key={request.id} className="rounded-lg border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2 dark:border-slate-800">
                  <span className="truncate text-sm font-medium">{request.name}</span>
                  <button
                    type="button"
                    onClick={() => handleCreate(request.id)}
                    className="shrink-0 text-xs font-medium text-veyra-600 hover:underline dark:text-veyra-400"
                  >
                    + New
                  </button>
                </div>
                {configs.length === 0 ? (
                  <p className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">No stress configs</p>
                ) : (
                  <ul>
                    {configs.map((config) => (
                      <li key={config.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedId(config.id)}
                          className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm ${
                            selectedId === config.id
                              ? "bg-veyra-100 dark:bg-veyra-600/20"
                              : "hover:bg-slate-50 dark:hover:bg-slate-900"
                          }`}
                        >
                          <span className="flex-1 truncate">{config.name}</span>
                          <span className="text-xs text-slate-400">{config.pattern.type}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex-1 space-y-8">
          {!selected ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">Select a stress config to edit it.</p>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1">
                  <StressConfigEditor
                    key={selected.id}
                    config={selected}
                    onSave={saveConfig}
                    onDelete={(id) => handleDelete(id, selected.name)}
                  />
                </div>
                <div className="shrink-0">
                  {isRunning ? (
                    <Button variant="danger" onClick={handleStop}>
                      Stop
                    </Button>
                  ) : (
                    <Button variant="primary" onClick={() => handleStart(selected)}>
                      Start Run
                    </Button>
                  )}
                </div>
              </div>

              {activeRun && (
                <section className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold">
                      {isRunning ? "Live run" : `Run ${activeRun.status}`} — {activeRun.stressConfigName}
                    </h3>
                    <div className="flex items-center gap-2">
                      {activeRun.alertTriggered && (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700 dark:bg-red-950 dark:text-red-300">
                          Alert triggered
                        </span>
                      )}
                      {activeRun.errorCount > 0 && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                          {activeRun.errorCount} Errors
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mb-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                    <Stat label="Total requests" value={activeRun.totalCount} />
                    <Stat
                      label="Errors"
                      value={activeRun.errorCount}
                      subtext={activeRun.totalCount > 0 ? `${((activeRun.errorCount / activeRun.totalCount) * 100).toFixed(1)}%` : undefined}
                    />
                    <Stat label="Max concurrency" value={activeRun.maxConcurrencyReached} />
                    <Stat label="p95 (ms)" value={activeRun.p95Ms !== null ? Math.round(activeRun.p95Ms) : "—"} />
                  </div>

                  {/* Section Tabs */}
                  <div className="mb-4 flex items-center gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setActiveTab("overview")}
                      className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                        activeTab === "overview"
                          ? "bg-veyra-600 text-white dark:bg-veyra-500"
                          : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                      }`}
                    >
                      Throughput & Latency
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("errors")}
                      className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                        activeTab === "errors"
                          ? "bg-rose-600 text-white dark:bg-rose-500"
                          : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                      }`}
                    >
                      <span>Error Analysis</span>
                      {activeRun.errorCount > 0 && (
                        <span className="rounded-full bg-rose-500/30 px-1.5 text-[10px] text-rose-200">
                          {activeRun.errorCount}
                        </span>
                      )}
                    </button>
                  </div>

                  {activeTab === "overview" ? (
                    <div>
                      <RpsLatencyChart snapshots={snapshots} />
                      {!isRunning && activeResults.length > 0 && (
                        <div className="mt-4">
                          <h4 className="mb-2 text-xs font-semibold uppercase text-slate-500 dark:text-slate-400">
                            Latency distribution
                          </h4>
                          <LatencyHistogram results={activeResults} />
                          <div className="mt-2 flex gap-3 text-xs">
                            <a
                              href={stressRunsApi.resultsCsvUrl(activeProject.slug, activeRun.id)}
                              className="font-medium text-veyra-600 hover:underline dark:text-veyra-400"
                            >
                              Export CSV
                            </a>
                            <a
                              href={stressRunsApi.resultsJsonUrl(activeProject.slug, activeRun.id)}
                              className="font-medium text-veyra-600 hover:underline dark:text-veyra-400"
                            >
                              Export JSON
                            </a>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <StressErrorAnalysisView
                      results={activeResults}
                      snapshots={snapshots}
                      alertMaxErrorRate={selected.alertRules.maxErrorRatePercent}
                    />
                  )}
                </section>
              )}
            </>
          )}

          <section>
            <h2 className="mb-3 font-semibold">Run history</h2>
            {history.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No runs yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-xs uppercase text-slate-500 dark:text-slate-400">
                    <th className="pb-2">Started</th>
                    <th className="pb-2">Config</th>
                    <th className="pb-2">Status</th>
                    <th className="pb-2">Requests</th>
                    <th className="pb-2">Errors</th>
                    <th className="pb-2" />
                  </tr>
                </thead>
                <tbody>
                  {history.map((run) => (
                    <tr key={run.id} className="border-t border-slate-200 dark:border-slate-800">
                      <td className="py-1.5">{new Date(run.startedAt).toLocaleString()}</td>
                      <td className="py-1.5">{run.stressConfigName}</td>
                      <td className="py-1.5">{run.status}</td>
                      <td className="py-1.5">{run.totalCount}</td>
                      <td className="py-1.5 text-red-600 dark:text-red-400">{run.errorCount}</td>
                      <td className="py-1.5 text-right">
                        <button
                          type="button"
                          onClick={() => void loadRun(activeProject.slug, run.id)}
                          className="text-xs font-medium text-veyra-600 hover:underline dark:text-veyra-400"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {selectedRun && (
            <section className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-semibold">Run detail — {new Date(selectedRun.startedAt).toLocaleString()}</h3>
                <div className="flex gap-2">
                  <a
                    href={stressRunsApi.resultsCsvUrl(activeProject.slug, selectedRun.id)}
                    className="text-xs font-medium text-veyra-600 hover:underline dark:text-veyra-400"
                  >
                    Export CSV
                  </a>
                  <a
                    href={stressRunsApi.resultsJsonUrl(activeProject.slug, selectedRun.id)}
                    className="text-xs font-medium text-veyra-600 hover:underline dark:text-veyra-400"
                  >
                    Export JSON
                  </a>
                </div>
              </div>

              <div className="mb-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <Stat label="Total requests" value={selectedRun.totalCount} />
                <Stat
                  label="Errors"
                  value={selectedRun.errorCount}
                  subtext={selectedRun.totalCount > 0 ? `${((selectedRun.errorCount / selectedRun.totalCount) * 100).toFixed(1)}%` : undefined}
                />
                <Stat label="RPS avg" value={selectedRun.rpsAvg !== null ? selectedRun.rpsAvg.toFixed(1) : "—"} />
                <Stat label="p99 (ms)" value={selectedRun.p99Ms !== null ? Math.round(selectedRun.p99Ms) : "—"} />
              </div>

              {/* History Tabs */}
              <div className="mb-4 flex items-center gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setHistoryTab("overview")}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                    historyTab === "overview"
                      ? "bg-veyra-600 text-white dark:bg-veyra-500"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  }`}
                >
                  Latency Distribution
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTab("errors")}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                    historyTab === "errors"
                      ? "bg-rose-600 text-white dark:bg-rose-500"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                  }`}
                >
                  <span>Error Analysis</span>
                  {selectedRun.errorCount > 0 && (
                    <span className="rounded-full bg-rose-500/30 px-1.5 text-[10px] text-rose-200">
                      {selectedRun.errorCount}
                    </span>
                  )}
                </button>
              </div>

              {historyTab === "overview" ? (
                historyResults.length > 0 && <LatencyHistogram results={historyResults} />
              ) : (
                <StressErrorAnalysisView
                  results={historyResults}
                  snapshots={selectedRun.metrics || []}
                  alertMaxErrorRate={selected?.alertRules.maxErrorRatePercent}
                />
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, subtext }: { label: string; value: string | number; subtext?: string }) {
  return (
    <div>
      <div className="text-xs uppercase text-slate-500 dark:text-slate-400">{label}</div>
      <div className="text-lg font-semibold">{value}</div>
      {subtext && <div className="text-[11px] text-slate-500 dark:text-slate-400">{subtext}</div>}
    </div>
  );
}
