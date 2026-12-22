/**
 * Today: where you are in the day, by the sun rather than the clock.
 *
 * Reads from the unified loadDaySnapshot seam so the Day Ring, caffeine decay arc,
 * Focus Runner, replan controls, advisories, check-in drawer, and schedule list share
 * one live state.
 */

import { DayRing } from "@/components/day-ring/day-ring";
import { RingLegend } from "@/components/day-ring/ring-legend";
import { AdvisoryPanel } from "@/components/today/advisory-panel";
import { CircadianTwin } from "@/components/today/circadian-twin";
import { DayLogDrawer } from "@/components/today/day-log-drawer";
import { DayNumbers } from "@/components/today/day-numbers";
import { FocusRunner } from "@/components/today/focus-runner";
import { LandmarkList } from "@/components/today/landmark-list";
import { NowNext } from "@/components/today/now-next";
import { ReplanControls } from "@/components/today/replan-controls";
import { ScheduleList } from "@/components/today/schedule-list";
import { WindowsCard } from "@/components/today/windows-card";
import { Card } from "@/components/ui/card";
import { activeCaffeineMg, caffeineAtBedtime } from "@/lib/caffeine";
import { loadDaySnapshot } from "@/lib/snapshot";
import { formatClock, formatLongDate, minuteOfDayInZone, parseISODate } from "@/lib/time";

export const metadata = {
  title: "Today",
  description: "Where you are in the day, by the sun rather than the clock.",
};

export default async function TodayPage() {
  const now = new Date();
  const nowIso = now.toISOString();
  const view = await loadDaySnapshot(now);
  const { plan, day, clock24h, timeZone } = view;
  const nowMinute = minuteOfDayInZone(now, timeZone);

  const clock = (m: number | null) => (m === null ? "n/a" : formatClock(m, { hour24: clock24h }));
  const caffeineDoses = view.nourish.caffeine.map((c) => ({
    atMinute: c.atMinute,
    milligrams: c.milligrams,
    source: c.source,
  }));
  const activeMg = activeCaffeineMg(caffeineDoses, nowMinute);
  const bedMg = caffeineAtBedtime(caffeineDoses, plan.personal.bedtime);

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-text-1">
            {formatLongDate(parseISODate(view.date))}
          </h1>
          <p className="nums mt-1 text-sm text-text-3">
            {plan.place.city}, {plan.place.region} · sunrise {clock(plan.sun.sunrise)} · sunset{" "}
            {clock(plan.sun.sunset)}
            {caffeineDoses.length > 0 ? ` · caffeine ${Math.round(activeMg)} mg now (${Math.round(bedMg)} mg at bed)` : ""}
          </p>
        </div>
        <FocusRunner date={view.date} entries={day.entries} completions={view.completions} />
      </header>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <Card>
          <DayRing
            plan={plan}
            clock24h={clock24h}
            nowIso={nowIso}
            caffeine={caffeineDoses}
          />
          <RingLegend clock24h={clock24h} />
        </Card>
        <div className="space-y-4">
          <NowNext plan={plan} clock24h={clock24h} nowIso={nowIso} />
          <AdvisoryPanel advisories={view.advisories} />
        </div>
      </div>

      <DayLogDrawer
        date={view.date}
        initial={view.dayLog}
        defaultWakeMinute={plan.personal.wake}
        defaultBedtimeMinute={plan.personal.previousBedtime}
      />

      <ReplanControls
        plan={plan}
        day={day}
        completions={view.completions}
        clock24h={clock24h}
        nowIso={nowIso}
        timeZone={timeZone}
      />

      <ScheduleList
        date={view.date}
        entries={day.entries}
        completions={view.completions}
        clock24h={clock24h}
        nowIso={nowIso}
        timeZone={timeZone}
        routineName={view.routine.name}
      />

      <DayNumbers plan={plan} clock24h={clock24h} />

      <CircadianTwin
        wakeMinute={plan.personal.wake}
        bedtimeMinute={plan.personal.bedtime}
        sunriseMinute={plan.sun.sunrise ?? 360}
        sunsetMinute={plan.sun.sunset ?? 1080}
        clock24h={clock24h}
      />

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <LandmarkList plan={plan} clock24h={clock24h} nowIso={nowIso} />
        <WindowsCard plan={plan} clock24h={clock24h} />
      </div>
    </div>
  );
}
