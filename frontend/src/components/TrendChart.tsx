import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { StressRunSummary } from "../models/stressTest";

interface TrendChartProps {
  runs: StressRunSummary[];
}

/** RPS avg + p95 latency across a stress config's historical runs (Phase 9 trend view). */
export function TrendChart({ runs }: TrendChartProps) {
  if (runs.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-xs text-slate-500 dark:text-slate-400">
        No completed runs yet for this config.
      </div>
    );
  }

  const data = runs.map((run) => ({
    label: new Date(run.startedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
    rpsAvg: run.rpsAvg !== null ? Math.round(run.rpsAvg * 10) / 10 : null,
    p95Ms: run.p95Ms !== null ? Math.round(run.p95Ms) : null
  }));

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-slate-200 dark:stroke-slate-700" />
          <XAxis dataKey="label" tick={{ fontSize: 11 }} />
          <YAxis yAxisId="rps" tick={{ fontSize: 11 }} width={36} />
          <YAxis yAxisId="latency" orientation="right" tick={{ fontSize: 11 }} width={40} />
          <Tooltip contentStyle={{ fontSize: 12 }} />
          <Line yAxisId="rps" type="monotone" dataKey="rpsAvg" name="RPS avg" stroke="#4f46e5" strokeWidth={2} />
          <Line yAxisId="latency" type="monotone" dataKey="p95Ms" name="p95 (ms)" stroke="#f97316" strokeWidth={2} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
