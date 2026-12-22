"use client";

/**
 * Real Recharts data visualizations + 90-day adherence heatmap for Insights.
 */

import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardHeader } from "@/components/ui/card";
import type { HeatmapDay, RegressionStats, SleepPvtPoint } from "@/lib/insights";

export function SleepPvtScatter({
  points,
  stats,
}: {
  points: readonly SleepPvtPoint[];
  stats: RegressionStats | null;
}) {
  return (
    <Card padded>
      <CardHeader
        title="Sleep vs PVT dose-response"
        subtitle={
          stats
            ? `n = ${stats.n} paired days · Pearson r = ${stats.r} (negative means more sleep = faster RT)`
            : "Log sleep and run PVT on the same mornings (need ≥ 3 paired days)."
        }
      />
      {points.length < 2 ? (
        <p className="py-8 text-center text-xs text-text-3">
          {points.length} paired day{points.length === 1 ? "" : "s"} so far. Complete morning check-ins + PVT to unlock your personal curve.
        </p>
      ) : (
        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 10, right: 16, bottom: 8, left: 0 }}>
              <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" />
              <XAxis
                type="number"
                dataKey="sleepHours"
                name="Sleep"
                unit="h"
                domain={["auto", "auto"]}
                tick={{ fill: "var(--text-3)", fontSize: 11 }}
              />
              <YAxis
                type="number"
                dataKey="pvtMedianRt"
                name="PVT"
                unit="ms"
                domain={["auto", "auto"]}
                tick={{ fill: "var(--text-3)", fontSize: 11 }}
              />
              <Tooltip
                cursor={{ strokeDasharray: "3 3" }}
                contentStyle={{
                  background: "var(--surface)",
                  border: "1px solid var(--line)",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
              />
              <Scatter name="Days" data={[...points]} fill="var(--accent)" />
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

export function PvtTrendChart({
  data,
}: {
  data: readonly { date: string; medianRt: number }[];
}) {
  if (data.length === 0) return null;
  return (
    <Card padded>
      <CardHeader title="PVT trend" subtitle={`${data.length} sessions · lower is faster`} />
      <div className="h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={[...data]} margin={{ top: 10, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" />
            <XAxis dataKey="date" tick={{ fill: "var(--text-3)", fontSize: 10 }} minTickGap={24} />
            <YAxis unit="ms" tick={{ fill: "var(--text-3)", fontSize: 11 }} width={52} />
            <Tooltip
              contentStyle={{
                background: "var(--surface)",
                border: "1px solid var(--line)",
                borderRadius: "8px",
                fontSize: "12px",
              }}
            />
            <ReferenceLine y={250} stroke="var(--ok)" strokeDasharray="4 4" label={{ value: "250 ms", fill: "var(--ok)", fontSize: 10 }} />
            <Line
              type="monotone"
              dataKey="medianRt"
              stroke="var(--accent)"
              strokeWidth={2}
              dot={{ r: 3, fill: "var(--accent)" }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function SleepHistoryChart({
  data,
  targetHours,
}: {
  data: readonly { date: string; hours: number }[];
  targetHours: number;
}) {
  if (data.length === 0) return null;
  return (
    <Card padded>
      <CardHeader title="Sleep history" subtitle={`Target ${targetHours.toFixed(1)}h`} />
      <div className="h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={[...data]} margin={{ top: 10, right: 16, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" />
            <XAxis dataKey="date" tick={{ fill: "var(--text-3)", fontSize: 10 }} minTickGap={24} />
            <YAxis unit="h" tick={{ fill: "var(--text-3)", fontSize: 11 }} width={36} />
            <Tooltip
              contentStyle={{
                background: "var(--surface)",
                border: "1px solid var(--line)",
                borderRadius: "8px",
                fontSize: "12px",
              }}
            />
            <ReferenceLine y={targetHours} stroke="var(--ok)" strokeDasharray="4 4" />
            <Bar dataKey="hours" fill="var(--accent)" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

export function AdherenceHeatmap({ days }: { days: readonly HeatmapDay[] }) {
  const tone = (d: HeatmapDay) => {
    if (d.total === 0 || d.done === 0) return "bg-surface-2";
    if (d.ratio >= 0.85) return "bg-accent";
    if (d.ratio >= 0.6) return "bg-accent/70";
    if (d.ratio >= 0.3) return "bg-accent/40";
    return "bg-accent/20";
  };

  return (
    <Card padded>
      <CardHeader
        title="90-day adherence"
        subtitle="Completion ratio across your routine each day"
      />
      <div className="grid grid-cols-[repeat(15,minmax(0,1fr))] sm:grid-cols-[repeat(18,minmax(0,1fr))] gap-1">
        {days.map((d) => (
          <div
            key={d.date}
            title={`${d.date}: ${d.done}/${d.total} (${Math.round(d.ratio * 100)}%)`}
            className={`aspect-square rounded-sm transition-colors ${tone(d)}`}
          />
        ))}
      </div>
      <div className="mt-3 flex items-center justify-end gap-1.5 text-[10px] text-text-3">
        <span>Less</span>
        <span className="h-2.5 w-2.5 rounded-sm bg-surface-2" />
        <span className="h-2.5 w-2.5 rounded-sm bg-accent/20" />
        <span className="h-2.5 w-2.5 rounded-sm bg-accent/40" />
        <span className="h-2.5 w-2.5 rounded-sm bg-accent/70" />
        <span className="h-2.5 w-2.5 rounded-sm bg-accent" />
        <span>More</span>
      </div>
    </Card>
  );
}
