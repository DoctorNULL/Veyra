import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
import type { StressMetricsSnapshot } from "../models/stressTest";

interface StressErrorVsCountChartProps {
  snapshots: StressMetricsSnapshot[];
  breakingPointConcurrency?: number | null;
}

/** Analyzes how errors scale against concurrency and request throughput. */
export function StressErrorVsCountChart({
  snapshots,
  breakingPointConcurrency
}: StressErrorVsCountChartProps) {
  if (snapshots.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-xs text-slate-500 dark:text-slate-400">
        Waiting for concurrency metric data…
      </div>
    );
  }

  // Aggregate stats per concurrency level
  const concurrencyMap = new Map<
    number,
    { concurrency: number; totalRequests: number; totalErrors: number }
  >();

  for (const s of snapshots) {
    const c = s.activeConcurrency;
    const errors = s.errorCount ?? Math.round((s.errorRatePercent / 100) * s.requestCount);
    const existing = concurrencyMap.get(c);
    if (existing) {
      existing.totalRequests += s.requestCount;
      existing.totalErrors += errors;
    } else {
      concurrencyMap.set(c, {
        concurrency: c,
        totalRequests: s.requestCount,
        totalErrors: errors
      });
    }
  }

  const data = Array.from(concurrencyMap.values())
    .sort((a, b) => a.concurrency - b.concurrency)
    .map((item) => {
      const errorRate = item.totalRequests > 0 ? (item.totalErrors / item.totalRequests) * 100 : 0;
      const successCount = Math.max(0, item.totalRequests - item.totalErrors);
      return {
        concurrency: item.concurrency,
        label: `${item.concurrency} VU`,
        totalRequests: item.totalRequests,
        successCount,
        errorCount: item.totalErrors,
        errorRate: Math.round(errorRate * 10) / 10
      };
    });

  return (
    <div className="h-60 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-slate-200 dark:stroke-slate-700" />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11 }}
            label={{ value: "Concurrency", position: "insideBottomRight", offset: -4, fontSize: 11 }}
          />
          <YAxis
            yAxisId="requests"
            tick={{ fontSize: 11 }}
            width={40}
            allowDecimals={false}
          />
          <YAxis
            yAxisId="errorRate"
            orientation="right"
            tick={{ fontSize: 11 }}
            width={36}
            unit="%"
            domain={[0, (dataMax: number) => Math.max(10, Math.ceil(dataMax * 1.1))]}
          />
          <Tooltip
            contentStyle={{ fontSize: 12, backgroundColor: "rgba(15, 23, 42, 0.9)", borderColor: "#334155", color: "#f8fafc" }}
            formatter={(value: any, name: string) => {
              if (name === "Error Rate") return [`${value}%`, name];
              return [value, name];
            }}
          />
          {breakingPointConcurrency !== null && breakingPointConcurrency !== undefined && (
            <ReferenceLine
              yAxisId="requests"
              x={`${breakingPointConcurrency} VU`}
              label={{ value: `Breaking Point (${breakingPointConcurrency} VU)`, fill: "#f43f5e", fontSize: 10, position: "insideTopLeft" }}
              stroke="#f43f5e"
              strokeDasharray="4 4"
            />
          )}
          <Bar
            yAxisId="requests"
            dataKey="successCount"
            name="Success Requests"
            fill="#10b981"
            stackId="requests"
            radius={[0, 0, 0, 0]}
          />
          <Bar
            yAxisId="requests"
            dataKey="errorCount"
            name="Failed Requests"
            fill="#f43f5e"
            stackId="requests"
            radius={[4, 4, 0, 0]}
          />
          <Line
            yAxisId="errorRate"
            type="monotone"
            dataKey="errorRate"
            name="Error Rate"
            stroke="#e11d48"
            strokeWidth={2.5}
            dot={{ r: 3, fill: "#e11d48" }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
