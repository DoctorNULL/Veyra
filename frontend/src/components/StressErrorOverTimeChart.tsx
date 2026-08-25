import {
  Area,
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

interface StressErrorOverTimeChartProps {
  snapshots: StressMetricsSnapshot[];
  alertMaxErrorRate?: number | null;
}

/** Visualizes Error Rate (%) and Error Count over elapsed time alongside Concurrency. */
export function StressErrorOverTimeChart({ snapshots, alertMaxErrorRate }: StressErrorOverTimeChartProps) {
  if (snapshots.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center text-xs text-slate-500 dark:text-slate-400">
        Waiting for error timeline snapshots…
      </div>
    );
  }

  const data = snapshots.map((s) => {
    const errorCount = s.errorCount ?? Math.round((s.errorRatePercent / 100) * s.requestCount);
    return {
      elapsedSec: Math.round(s.elapsedSec),
      errorRate: Math.round(s.errorRatePercent * 10) / 10,
      errorCount,
      rps: Math.round(s.rps * 10) / 10,
      concurrency: s.activeConcurrency
    };
  });

  return (
    <div className="h-60 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="errorRateGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.4} />
              <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" className="stroke-slate-200 dark:stroke-slate-700" />
          <XAxis
            dataKey="elapsedSec"
            tick={{ fontSize: 11 }}
            label={{ value: "s", position: "insideBottomRight", offset: -4, fontSize: 11 }}
          />
          <YAxis
            yAxisId="errorRate"
            tick={{ fontSize: 11 }}
            width={40}
            unit="%"
            domain={[0, (dataMax: number) => Math.max(10, Math.ceil(dataMax * 1.1))]}
          />
          <YAxis
            yAxisId="concurrency"
            orientation="right"
            tick={{ fontSize: 11 }}
            width={36}
            allowDecimals={false}
          />
          <Tooltip
            contentStyle={{ fontSize: 12, backgroundColor: "rgba(15, 23, 42, 0.9)", borderColor: "#334155", color: "#f8fafc" }}
            formatter={(value: any, name: string) => {
              if (name === "Error Rate") return [`${value}%`, name];
              return [value, name];
            }}
          />
          {alertMaxErrorRate !== null && alertMaxErrorRate !== undefined && alertMaxErrorRate > 0 && (
            <ReferenceLine
              yAxisId="errorRate"
              y={alertMaxErrorRate}
              label={{ value: `Alert Max (${alertMaxErrorRate}%)`, fill: "#ef4444", fontSize: 10, position: "top" }}
              stroke="#ef4444"
              strokeDasharray="4 4"
            />
          )}
          <Area
            yAxisId="errorRate"
            type="monotone"
            dataKey="errorRate"
            name="Error Rate"
            stroke="#f43f5e"
            fill="url(#errorRateGrad)"
            strokeWidth={2}
          />
          <Line
            yAxisId="concurrency"
            type="stepAfter"
            dataKey="concurrency"
            name="Concurrency"
            stroke="#3b82f6"
            strokeDasharray="3 3"
            dot={false}
            strokeWidth={1.5}
          />
          <Line
            yAxisId="errorRate"
            type="monotone"
            dataKey="errorCount"
            name="Errors/sec"
            stroke="#f97316"
            dot={false}
            strokeWidth={1.5}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
