import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { StressMetricsSnapshot } from "../models/stressTest";

interface RpsLatencyChartProps {
  snapshots: StressMetricsSnapshot[];
}

/** Live RPS + p95 latency over elapsed time, fed by SSE snapshots while a run is in progress. */
export function RpsLatencyChart({ snapshots }: RpsLatencyChartProps) {
  if (snapshots.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-xs text-slate-500 dark:text-slate-400">
        Waiting for the first metrics snapshot…
      </div>
    );
  }

  const data = snapshots.map((s) => ({
    elapsedSec: Math.round(s.elapsedSec),
    rps: Math.round(s.rps * 10) / 10,
    p95Ms: s.p95Ms !== null ? Math.round(s.p95Ms) : null
  }));

  return (
    <div className="h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-slate-200 dark:stroke-slate-700" />
          <XAxis dataKey="elapsedSec" tick={{ fontSize: 11 }} label={{ value: "s", position: "insideBottomRight", offset: -4, fontSize: 11 }} />
          <YAxis yAxisId="rps" tick={{ fontSize: 11 }} width={36} />
          <YAxis yAxisId="latency" orientation="right" tick={{ fontSize: 11 }} width={40} />
          <Tooltip contentStyle={{ fontSize: 12 }} />
          <Line yAxisId="rps" type="monotone" dataKey="rps" name="RPS" stroke="#4f46e5" dot={false} strokeWidth={2} />
          <Line yAxisId="latency" type="monotone" dataKey="p95Ms" name="p95 (ms)" stroke="#f97316" dot={false} strokeWidth={2} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
