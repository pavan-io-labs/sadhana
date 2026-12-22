/**
 * Unified server-side day snapshot.
 *
 * Every surface that reads or judges a day (Today, Briefing, Insights, ICS, and selftest)
 * goes through this seam so none of them silently pass zeros/nulls or disagree on what
 * today contains.
 *
 * Server-only: touches SQLite through Drizzle.
 */

import { type CompletionMap, completionsOn, ensureRoutine } from "./blocks";
import { composeEveningBriefing, composeMorningBriefing, type Briefing, type BriefingInput } from "./briefing";
import { buildDayPlan, type DayPlan } from "./day";
import { listGames } from "./games";
import { type DayLog, getDayLog, listDayLogs, nourishOn, type NourishDay } from "./nourish";
import { type Advisory, evaluateRules, type RuleContext } from "./rules";
import { resolveDay, type ResolvedDay } from "./schedule";
import { dayInputFromSettings, renderSettings } from "./settings";
import type { Settings } from "./db/schema";
import {
  addDays,
  type CalendarDate,
  parseISODate,
  sleepDurationMinutes,
  toISODate,
  todayInZone,
} from "./time";
import { isDeloadWeek, sessionsOnDate, weekInCycle } from "./training";

export type RoutineLabel = {
  id: number;
  slug: string;
  name: string;
  isPreset: boolean;
};

export type DaySnapshot = {
  date: string;
  settings: Settings;
  plan: DayPlan;
  day: ResolvedDay;
  routine: RoutineLabel;
  completions: CompletionMap;
  dayLog: DayLog | null;
  /** Oldest first, ending on `date`, for resting-HR drift and social jetlag rules. */
  recentLogs: DayLog[];
  nourish: NourishDay;
  pvtMedianRt: number | null;
  sleepMinutes: number | null;
  completedBlocks: number;
  totalBlocks: number;
  isDeload: boolean;
  sessionNames: string[];
  advisories: Advisory[];
  briefingInput: BriefingInput;
  briefingMorning: Briefing;
  briefingEvening: Briefing;
  timeZone: string;
  clock24h: boolean;
};

export function ruleContextOf(input: {
  plan: DayPlan;
  day: ResolvedDay;
  track: RuleContext["track"];
  recentLogs?: readonly DayLog[];
  caffeine?: NourishDay["caffeine"];
}): RuleContext {
  return {
    plan: input.plan,
    day: input.day,
    track: input.track,
    logs: input.recentLogs?.map((log) => ({
      date: log.date,
      wakeMinute: log.wakeMinute,
      restingHr: log.restingHr,
    })),
    caffeine: input.caffeine?.map((dose) => ({
      atMinute: dose.atMinute,
      milligrams: dose.milligrams,
    })),
  };
}

export async function loadDaySnapshotOn(
  date: CalendarDate,
  settingsOverride?: Settings,
): Promise<DaySnapshot> {
  const settings = settingsOverride ?? (await renderSettings());
  const iso = toISODate(date);
  const fromIso = toISODate(addDays(date, -29));

  const plan = buildDayPlan(date, dayInputFromSettings(settings));
  const routine = await ensureRoutine();
  const day = resolveDay(plan, routine.blocks);

  const [completions, dayLog, recentDesc, nourish, pvtResults] = await Promise.all([
    completionsOn(iso),
    getDayLog(iso),
    listDayLogs(fromIso, iso),
    nourishOn(iso),
    listGames({ game: "pvt", date: iso, limit: 1 }),
  ]);

  const recentLogs = [...recentDesc].reverse();

  const advisories = evaluateRules(
    ruleContextOf({
      plan,
      day,
      track: { id: settings.activeTrack, startedOn: settings.trackStartedOn },
      recentLogs,
      caffeine: nourish.caffeine,
    }),
    { muted: settings.mutedRules ?? [] },
  );

  const week = weekInCycle(
    settings.trackStartedOn ? parseISODate(settings.trackStartedOn) : null,
    date,
  );
  const isDeload = isDeloadWeek(week);
  const sessions = sessionsOnDate(date, settings.activeTrack);
  const sessionNames = sessions.map((s) => s.name);

  const totalBlocks = day.entries.length;
  const completedBlocks = day.entries.filter((e) => completions[e.block.id] === "done").length;

  const sleepMinutes =
    dayLog && dayLog.sleepMinute !== null && dayLog.wakeMinute !== null
      ? sleepDurationMinutes(dayLog.sleepMinute, dayLog.wakeMinute)
      : null;

  const pvtMedianRt = pvtResults[0]?.primaryMetric ?? null;
  const caffeineMg = nourish.caffeine.reduce((sum, c) => sum + c.milligrams, 0);
  const lastFoodMinute =
    nourish.meals.length > 0 ? Math.max(...nourish.meals.map((m) => m.atMinute)) : null;
  const waterMl = nourish.hydration?.milliliters ?? 0;

  const briefingInput: BriefingInput = {
    plan,
    clock24h: settings.clock24h,
    activeTrack: settings.activeTrack,
    sessionNames,
    isDeload,
    completedBlocks,
    totalBlocks,
    sleepMinutes,
    restingHr: dayLog?.restingHr ?? null,
    pvtMedianRt,
    caffeineMg,
    lastFoodMinute,
    waterMl,
  };

  return {
    date: iso,
    settings,
    plan,
    day,
    routine: {
      id: routine.routine.id,
      slug: routine.routine.slug,
      name: routine.routine.name,
      isPreset: routine.routine.isPreset,
    },
    completions,
    dayLog,
    recentLogs,
    nourish,
    pvtMedianRt,
    sleepMinutes,
    completedBlocks,
    totalBlocks,
    isDeload,
    sessionNames,
    advisories,
    briefingInput,
    briefingMorning: composeMorningBriefing(briefingInput),
    briefingEvening: composeEveningBriefing(briefingInput),
    timeZone: settings.timeZone,
    clock24h: settings.clock24h,
  };
}

export async function loadDaySnapshot(now: Date = new Date()): Promise<DaySnapshot> {
  const settings = await renderSettings();
  return loadDaySnapshotOn(todayInZone(settings.timeZone, now), settings);
}
