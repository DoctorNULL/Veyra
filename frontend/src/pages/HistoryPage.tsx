import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { TrendChart } from "../components/TrendChart";
import { useActiveProject } from "../stores/projectStore";
import { useTestRunsStore } from "../stores/testRunsStore";
import { useStressConfigsStore } from "../stores/stressConfigsStore";
import { stressRunsApi } from "../services/stressRunsApi";
import type { TestRunSummary } from "../models/testRun";
import type { StressRunSummary, StressTrendResult } from "../models/stressTest";

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div>
      <div className="text-xs uppercase text-slate-500 dark:text-slate-400">{label}</div>
      <div className="text-lg font-semibold">{value}</div>
    </div>
  );
}

function TestRunCompare({ a, b }: { a: TestRunSummary; b: TestRunSummary }) {
  return (
    <div className="mt-4 grid grid-cols-2 gap-6 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
      {[a, b].map((run) => (
        <div key={run.id}>
          <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">{new Date(run.startedAt).toLocaleString()}</p>
          <div className="grid grid-cols-3 gap-3 text-sm">
            <Stat label="Total" value={run.totalCount} />
            <Stat label="Passed" value={run.passedCount} />
            <Stat label="Failed" value={run.failedCount} />
          </div>
        </div>
      ))}
    </div>
  );
}

function StressRunCompare({ a, b }: { a: StressRunSummary; b: StressRunSummary }) {
  return (
    <div className="mt-4 grid grid-cols-2 gap-6 rounded-lg border border-slate-200 p-4 dark:border-slate-800">
      {[a, b].map((run) => (
        <div key={run.id}>
          <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">{new Date(run.startedAt).toLocaleString()}</p>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <Stat label="Total" value={run.totalCount} />
            <Stat label="Errors" value={run.errorCount} />
            <Stat label="RPS avg" value={run.rpsAvg !== null ? run.rpsAvg.toFixed(1) : "—"} />
            <Stat label="p95 (ms)" value={run.p95Ms !== null ? Math.round(run.p95Ms) : "—"} />
            <Stat label="p99 (ms)" value={run.p99Ms !== null ? Math.round(run.p99Ms) : "—"} />
            <Stat label="Max concurrency" value={run.maxConcurrencyReached} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function HistoryPage() {
  const activeProject = useActiveProject();
  const { history: testRuns, loadHistory: loadTestHistory } = useTestRunsStore();
  const { stressConfigs, load: loadStressConfigs } = useStressConfigsStore();

  const [testSelection, setTestSelection] = useState<string[]>([]);
  const [selectedConfigId, setSelectedConfigId] = useState<string | null>(null);
  const [trend, setTrend] = useState<StressTrendResult | null>(null);
  const [stressCompareIds, setStressCompareIds] = useState<[string, string] | null>(null);

  useEffect(() => {
    if (activeProject) {
      void loadTestHistory(activeProject.slug);
      void loadStressConfigs(activeProject.slug);
    }
  }, [activeProject?.slug, loadTestHistory, loadStressConfigs]);

  useEffect(() => {
    if (!selectedConfigId && stressConfigs.length > 0) {
      setSelectedConfigId(stressConfigs[0].id);
    }
  }, [stressConfigs, selectedConfigId]);

  useEffect(() => {
    setTrend(null);
    setStressCompareIds(null);
    if (activeProject && selectedConfigId) {
      void stressRunsApi.trend(activeProject.slug, selectedConfigId).then(setTrend);
    }
  }, [activeProject?.slug, selectedConfigId]);

  if (!activeProject) {
    return (
      <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
        <p className="font-medium">No project open</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Open a project to browse history and trends.</p>
        <Link
          to="/projects"
          className="mt-4 inline-block rounded-md bg-veyra-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-veyra-700"
        >
          Go to Projects
        </Link>
      </div>
    );
  }

  const toggleTestSelection = (id: string) => {
    setTestSelection((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  };

  const testCompare =
    testSelection.length === 2
      ? ([testRuns.find((r) => r.id === testSelection[0]), testRuns.find((r) => r.id === testSelection[1])] as const)
      : null;

  const stressCompare =
    trend && stressCompareIds
      ? ([
          trend.runs.find((r) => r.id === stressCompareIds[0]),
          trend.runs.find((r) => r.id === stressCompareIds[1])
        ] as const)
      : null;

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">History</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Compare past test runs, and view RPS/latency trends across a stress config's run history.
        </p>
      </header>

      <section className="mb-10">
        <h2 className="mb-3 font-semibold">Test run history</h2>
        {testRuns.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">No test runs yet.</p>
        ) : (
          <>
            <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">Select two runs to compare them.</p>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-xs uppercase text-slate-500 dark:text-slate-400">
                  <th className="pb-2" />
                  <th className="pb-2">Started</th>
                  <th className="pb-2">Passed</th>
                  <th className="pb-2">Failed</th>
                </tr>
              </thead>
              <tbody>
                {testRuns.map((run) => (
                  <tr key={run.id} className="border-t border-slate-200 dark:border-slate-800">
                    <td className="py-1.5">
                      <input
                        type="checkbox"
                        checked={testSelection.includes(run.id)}
                        onChange={() => toggleTestSelection(run.id)}
                        className="h-4 w-4 rounded border-slate-300"
                      />
                    </td>
                    <td className="py-1.5">{new Date(run.startedAt).toLocaleString()}</td>
                    <td className="py-1.5 text-emerald-600 dark:text-emerald-400">{run.passedCount}</td>
                    <td className="py-1.5 text-red-600 dark:text-red-400">{run.failedCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {testCompare && testCompare[0] && testCompare[1] && <TestRunCompare a={testCompare[0]} b={testCompare[1]} />}
          </>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-semibold">Stress test trends</h2>
        {stressConfigs.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">No stress configs yet.</p>
        ) : (
          <>
            <select
              value={selectedConfigId ?? ""}
              onChange={(e) => setSelectedConfigId(e.target.value)}
              className="mb-3 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              {stressConfigs.map((config) => (
                <option key={config.id} value={config.id}>
                  {config.name}
                </option>
              ))}
            </select>

            {trend && (
              <>
                <div className="mb-3 flex items-center gap-2">
                  {trend.p99Degraded && (
                    <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700 dark:bg-red-950 dark:text-red-300">
                      p99 latency degraded &gt;10% vs. the previous run
                    </span>
                  )}
                </div>
                <TrendChart runs={trend.runs} />

                {trend.runs.length >= 2 && (
                  <div className="mt-4 flex flex-wrap items-end gap-3">
                    <label className="text-xs text-slate-500 dark:text-slate-400">
                      Compare
                      <select
                        onChange={(e) =>
                          setStressCompareIds((prev) => [e.target.value, prev?.[1] ?? trend.runs[trend.runs.length - 1].id])
                        }
                        className="mt-1 block rounded-md border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
                        defaultValue=""
                      >
                        <option value="" disabled>
                          Run A
                        </option>
                        {trend.runs.map((run) => (
                          <option key={run.id} value={run.id}>
                            {new Date(run.startedAt).toLocaleString()}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs text-slate-500 dark:text-slate-400">
                      vs.
                      <select
                        onChange={(e) => setStressCompareIds((prev) => [prev?.[0] ?? trend.runs[0].id, e.target.value])}
                        className="mt-1 block rounded-md border border-slate-300 bg-white px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900"
                        defaultValue=""
                      >
                        <option value="" disabled>
                          Run B
                        </option>
                        {trend.runs.map((run) => (
                          <option key={run.id} value={run.id}>
                            {new Date(run.startedAt).toLocaleString()}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
                {stressCompare && stressCompare[0] && stressCompare[1] && (
                  <StressRunCompare a={stressCompare[0]} b={stressCompare[1]} />
                )}
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}
