/**
 * /experiments: N-of-1 crossover self-experimentation lab notebook.
 */

import { and, desc, eq } from "drizzle-orm";
import { ExperimentsView, type ExperimentItem } from "@/components/experiments/experiments-view";
import { getDb, schema } from "@/lib/db";
import {
  analyzeCrossover,
  metricUnit,
  protocolBySlug,
  resolveSuggestedMetricValue,
  type DailyMetricSource,
} from "@/lib/experiments";
import { renderSettings } from "@/lib/settings";
import { calendarDateInZone, sleepDurationMinutes, toISODate } from "@/lib/time";

export const metadata = {
  title: "Experiments",
  description: "Counterbalanced N-of-1 crossover trials with exact paired permutation statistics.",
};

export default async function ExperimentsPage() {
  const [settings, db] = await Promise.all([renderSettings(), getDb()]);
  const todayISO = toISODate(calendarDateInZone(new Date(), settings.timeZone));

  const [rows, dayLogRows, pvtRows] = await Promise.all([
    db.select().from(schema.experiments).orderBy(desc(schema.experiments.id)),
    db.select().from(schema.dayLogs).where(eq(schema.dayLogs.date, todayISO)).limit(1),
    db
      .select()
      .from(schema.gameResults)
      .where(
        and(
          eq(schema.gameResults.date, todayISO),
          eq(schema.gameResults.game, "pvt"),
          eq(schema.gameResults.isPractice, false),
        ),
      )
      .orderBy(desc(schema.gameResults.id))
      .limit(1),
  ]);

  const todayLog = dayLogRows[0];
  const dailyMetrics: DailyMetricSource = {
    sleepMinutes:
      todayLog?.sleepMinute !== null &&
      todayLog?.sleepMinute !== undefined &&
      todayLog?.wakeMinute !== null &&
      todayLog?.wakeMinute !== undefined
        ? sleepDurationMinutes(todayLog.sleepMinute, todayLog.wakeMinute)
        : null,
    pvtMedianRt: pvtRows[0]?.primaryMetric ?? null,
    restingHr: todayLog?.restingHr ?? null,
    sleepQuality: todayLog?.sleepQuality ?? null,
    energy: todayLog?.energy ?? null,
  };

  const items: ExperimentItem[] = [];
  for (const exp of rows) {
    const logs = await db
      .select()
      .from(schema.experimentLogs)
      .where(eq(schema.experimentLogs.experimentId, exp.id))
      .orderBy(desc(schema.experimentLogs.date));
    const proto = protocolBySlug(exp.protocolSlug);
    const samples = logs
      .filter((l) => l.value !== null)
      .map((l) => ({ date: l.date, arm: l.arm, value: l.value! }));
    items.push({
      id: exp.id,
      protocolSlug: exp.protocolSlug,
      title: exp.title,
      armA: exp.armA,
      armB: exp.armB,
      outcomeMetric: exp.outcomeMetric,
      unit: proto?.unit ?? metricUnit(exp.outcomeMetric),
      suggestedValue: resolveSuggestedMetricValue(exp.outcomeMetric, dailyMetrics),
      startedOn: exp.startedOn,
      durationDays: exp.durationDays,
      status: exp.status,
      logs: logs.map((l) => ({
        id: l.id,
        date: l.date,
        arm: l.arm,
        value: l.value,
        note: l.note,
      })),
      analysis: analyzeCrossover(samples, proto?.lowerIsBetter ?? false),
    });
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-text-1">Experiments</h1>
        <p className="mt-1 text-sm text-text-3">
          Counterbalanced ABBA crossover trials evaluated with paired sign-flip permutation tests.
        </p>
      </header>

      <ExperimentsView todayISO={todayISO} experiments={items} />
    </div>
  );
}
