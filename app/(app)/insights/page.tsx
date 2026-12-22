/**
 * Insights — real Recharts dose-response scatter, 90-day adherence heatmap,
 * forgiving streaks, and corrected sleep duration math.
 */

import {
  AdherenceHeatmap,
  PvtTrendChart,
  SleepHistoryChart,
  SleepPvtScatter,
} from "@/components/insights/charts";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, Stat, StatGrid } from "@/components/ui/card";
import { ensureRoutine } from "@/lib/blocks";
import { getDb, schema } from "@/lib/db";
import {
  computeForgivingStreaks,
  pearsonRegression,
  type HeatmapDay,
  type SleepPvtPoint,
} from "@/lib/insights";
import { listGames } from "@/lib/games";
import { maskHas } from "@/lib/schedule";
import { renderSettings } from "@/lib/settings";
import {
  addDays,
  calendarDateInZone,
  formatDuration,
  parseISODate,
  sleepDurationMinutes,
  toISODate,
  weekdayOf,
} from "@/lib/time";
import { and, desc, gte, lte } from "drizzle-orm";

export const metadata = {
  title: "Insights",
  description: "Sleep vs PVT scatter, 90-day adherence heatmap, and forgiving streaks.",
};

export default async function InsightsPage() {
  const settings = await renderSettings();
  const today = calendarDateInZone(new Date(), settings.timeZone);
  const todayISO = toISODate(today);
  const start90 = toISODate(addDays(today, -89));

  const db = await getDb();
  const [recentLogs, pvtResultsDesc, completions90, routine] = await Promise.all([
    db
      .select()
      .from(schema.dayLogs)
      .orderBy(desc(schema.dayLogs.date))
      .limit(90),
    listGames({ game: "pvt", limit: 90 }),
    db
      .select()
      .from(schema.blockCompletions)
      .where(
        and(
          gte(schema.blockCompletions.date, start90),
          lte(schema.blockCompletions.date, todayISO),
        ),
      ),
    ensureRoutine(),
  ]);

  const logs30 = recentLogs.slice(0, 30);

  // Sleep durations using the corrected continuous-line helper.
  const sleepRows = logs30
    .filter((l) => l.sleepMinute !== null && l.wakeMinute !== null)
    .map((l) => ({
      date: l.date,
      minutes: sleepDurationMinutes(l.sleepMinute!, l.wakeMinute!),
    }))
    .reverse();

  const avgSleep =
    sleepRows.length > 0
      ? sleepRows.reduce((s, r) => s + r.minutes, 0) / sleepRows.length
      : null;

  const logsWithHr = logs30.filter((l) => l.restingHr !== null);
  const avgHr =
    logsWithHr.length > 0
      ? Math.round(logsWithHr.reduce((s, l) => s + (l.restingHr ?? 0), 0) / logsWithHr.length)
      : null;

  const pvtChron = [...pvtResultsDesc].reverse();
  const pvt30 = pvtResultsDesc.slice(0, 30);
  const avgPvt =
    pvt30.length > 0
      ? Math.round(pvt30.reduce((s, r) => s + (r.primaryMetric ?? 0), 0) / pvt30.length)
      : null;

  // Pair sleep hours and PVT median RT on matching calendar dates.
  const sleepByDate = new Map<string, number>();
  for (const log of recentLogs) {
    if (log.sleepMinute !== null && log.wakeMinute !== null) {
      sleepByDate.set(
        log.date,
        Math.round((sleepDurationMinutes(log.sleepMinute, log.wakeMinute) / 60) * 100) / 100,
      );
    }
  }
  const pvtByDate = new Map<string, number>();
  for (const r of pvtResultsDesc) {
    if (r.primaryMetric !== null && !pvtByDate.has(r.date)) {
      pvtByDate.set(r.date, r.primaryMetric);
    }
  }
  const scatterPoints: SleepPvtPoint[] = [];
  for (const [date, sleepHours] of sleepByDate) {
    const pvtMedianRt = pvtByDate.get(date);
    if (pvtMedianRt !== undefined) {
      scatterPoints.push({ date, sleepHours, pvtMedianRt });
    }
  }
  const regression = pearsonRegression(scatterPoints);

  // Build real 90-day adherence heatmap against active routine weekday masks.
  const enabledBlocks = routine.blocks.filter((b) => b.enabled);
  const doneByDate = new Map<string, number>();
  for (const c of completions90) {
    if (c.status === "done") {
      doneByDate.set(c.date, (doneByDate.get(c.date) ?? 0) + 1);
    }
  }
  const heatmapDays: HeatmapDay[] = [];
  let totalScheduled90 = 0;
  let totalDone90 = 0;
  for (let i = 89; i >= 0; i--) {
    const d = addDays(today, -i);
    const iso = toISODate(d);
    const weekday = weekdayOf(d);
    const total = enabledBlocks.filter((b) => maskHas(b.weekdayMask, weekday)).length;
    const done = doneByDate.get(iso) ?? 0;
    const ratio = total > 0 ? Math.min(1, done / total) : 0;
    heatmapDays.push({ date: iso, done, total, ratio });
    if (done > 0 || i < 30) {
      totalDone90 += done;
      totalScheduled90 += total;
    }
  }
  const completionRate =
    totalScheduled90 > 0 ? Math.round((totalDone90 / totalScheduled90) * 100) : 0;
  const streaks = computeForgivingStreaks(heatmapDays, 0.6);

  const hardTaskLogs = logs30.filter((l) => l.hardTaskBeforeNoon !== null);
  const hardTaskRate =
    hardTaskLogs.length > 0
      ? Math.round(
          (hardTaskLogs.filter((l) => l.hardTaskBeforeNoon).length / hardTaskLogs.length) * 100,
        )
      : null;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-text-1">Insights</h1>
        <p className="mt-1 text-sm text-text-3">
          {recentLogs.length} day log{recentLogs.length === 1 ? "" : "s"} ·{" "}
          {pvtResultsDesc.length} PVT session{pvtResultsDesc.length === 1 ? "" : "s"} ·{" "}
          {parseISODate(start90).month}/{parseISODate(start90).day} → {todayISO}
        </p>
      </header>

      <Card padded>
        <CardHeader title="The three numbers" subtitle="Last 30 days" />
        <StatGrid cols={3}>
          <Stat
            label="Avg sleep"
            value={avgSleep !== null ? formatDuration(avgSleep) : "n/a"}
            hint={
              avgSleep !== null
                ? avgSleep >= settings.sleepTargetMinutes - 15
                  ? "On target"
                  : "Below target"
                : "Check in on Today"
            }
            tone={
              avgSleep !== null && avgSleep >= settings.sleepTargetMinutes - 15
                ? "accent"
                : "default"
            }
          />
          <Stat
            label="Avg resting HR"
            value={avgHr !== null ? `${avgHr} bpm` : "n/a"}
            hint={avgHr !== null ? (avgHr <= 65 ? "Good range" : "Track the trend") : "Log HR on Today"}
          />
          <Stat
            label="Avg PVT"
            value={avgPvt !== null ? `${avgPvt} ms` : "n/a"}
            hint={
              avgPvt !== null
                ? avgPvt <= 250
                  ? "Well-rested range"
                  : avgPvt <= 350
                    ? "Moderate"
                    : "Possible sleep debt"
                : "Run PVT in Mind Gym"
            }
          />
        </StatGrid>
      </Card>

      <Card padded>
        <CardHeader
          title="Adherence & forgiving streaks"
          subtitle="5 of 7 days at ≥60% keeps your weekly rhythm alive"
          aside={
            <Badge tone={streaks.weeklyTargetMet ? "ok" : "neutral"}>
              {streaks.last7ActiveDays}/7 days this week
            </Badge>
          }
        />
        <StatGrid cols={3}>
          <Stat
            label="Completion rate"
            value={`${completionRate}%`}
            hint={`${totalDone90} of ${totalScheduled90} blocks`}
            tone={completionRate >= 80 ? "accent" : "default"}
          />
          <Stat
            label="Current / best streak"
            value={`${streaks.currentStreak} / ${streaks.bestStreak}d`}
            hint="Today doesn't break yesterday"
          />
          <Stat
            label="Hard task before noon"
            value={hardTaskRate !== null ? `${hardTaskRate}%` : "n/a"}
            hint="Pitta cognitive peak"
          />
        </StatGrid>
      </Card>

      <SleepPvtScatter points={scatterPoints} stats={regression} />

      <AdherenceHeatmap days={heatmapDays} />

      <div className="grid gap-4 lg:grid-cols-2">
        <PvtTrendChart
          data={pvtChron
            .filter((r) => r.primaryMetric !== null)
            .map((r) => ({ date: r.date.slice(5), medianRt: r.primaryMetric! }))}
        />
        <SleepHistoryChart
          data={sleepRows.map((r) => ({
            date: r.date.slice(5),
            hours: Math.round((r.minutes / 60) * 10) / 10,
          }))}
          targetHours={settings.sleepTargetMinutes / 60}
        />
      </div>
    </div>
  );
}
