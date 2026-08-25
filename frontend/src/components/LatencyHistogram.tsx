import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { StressResultRow } from "../models/stressTest";

interface LatencyHistogramProps {
  results: StressResultRow[];
  bucketCount?: number;
}

/** Client-side-bucketed latency distribution for a completed run's raw results. */
export function LatencyHistogram({ results, bucketCount = 12 }: LatencyHistogramProps) {
  const timings = results.filter((r): r is StressResultRow & { timingMs: number } => r.timingMs !== null).map((r) => r.timingMs);

  if (timings.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center text-xs text-slate-500 dark:text-slate-400">
        No timing data to chart.
      </div>
    );
  }

  const min = Math.min(...timings);
  const max = Math.max(...timings);
  const width = max === min ? 1 : (max - min) / bucketCount;

  const buckets = Array.from({ length: bucketCount }, (_, i) => {
    const start = min + i * width;
    return { start, count: 0 };
  });

  for (const timing of timings) {
    const index = width === 0 ? 0 : Math.min(bucketCount - 1, Math.floor((timing - min) / width));
    buckets[index].count += 1;
  }

  const data = buckets.map((bucket) => ({ label: `${Math.round(bucket.start)}`, count: bucket.count }));

  return (
    <div className="h-48 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-slate-200 dark:stroke-slate-700" />
          <XAxis dataKey="label" tick={{ fontSize: 10 }} label={{ value: "ms", position: "insideBottomRight", offset: -4, fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} width={30} allowDecimals={false} />
          <Tooltip contentStyle={{ fontSize: 12 }} />
          <Bar dataKey="count" fill="#4f46e5" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
