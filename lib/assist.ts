/**
 * The assistant's server side: delegates to `lib/snapshot.ts` so Today, Briefing, and
 * every rule evaluator share one consistent view of the day (including recent day logs,
 * today's caffeine intake, and user-muted rules).
 *
 * Server-only: it touches the database.
 */

import type { CompletionMap } from "./blocks";
import type { DayPlan } from "./day";
import type { Advisory, RuleContext } from "./rules";
import type { ResolvedDay } from "./schedule";
import { loadDaySnapshot, loadDaySnapshotOn, ruleContextOf, type RoutineLabel } from "./snapshot";
import type { CalendarDate } from "./time";

export type { RoutineLabel };

/** One day, assembled: the astronomy, the timetable, what was marked, and what the engine says. */
export type DayView = {
  /** ISO date in the user's zone. */
  date: string;
  plan: DayPlan;
  day: ResolvedDay;
  routine: RoutineLabel;
  completions: CompletionMap;
  advisories: Advisory[];
  /** For the client components that need to place "now" on the user's clock, not the browser's. */
  timeZone: string;
  clock24h: boolean;
};

/**
 * The rule context for a resolved day.
 *
 * Split out from `loadDay` so callers previewing a day edit can ask the engine about it
 * without a second round of queries.
 */
export function contextFor(
  plan: DayPlan,
  day: ResolvedDay,
  track: RuleContext["track"],
): RuleContext {
  return ruleContextOf({ plan, day, track });
}

/** Everything Today needs, in one call, with all live rules wired. */
export async function loadDay(now: Date = new Date()): Promise<DayView> {
  const snapshot = await loadDaySnapshot(now);
  return {
    date: snapshot.date,
    plan: snapshot.plan,
    day: snapshot.day,
    routine: snapshot.routine,
    completions: snapshot.completions,
    advisories: snapshot.advisories,
    timeZone: snapshot.timeZone,
    clock24h: snapshot.clock24h,
  };
}

/** The same assembly for a named date. */
export async function loadDayOn(date: CalendarDate): Promise<DayView> {
  const snapshot = await loadDaySnapshotOn(date);
  return {
    date: snapshot.date,
    plan: snapshot.plan,
    day: snapshot.day,
    routine: snapshot.routine,
    completions: snapshot.completions,
    advisories: snapshot.advisories,
    timeZone: snapshot.timeZone,
    clock24h: snapshot.clock24h,
  };
}
