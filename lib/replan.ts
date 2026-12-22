/**
 * Invariant-preserving Day Replan and Low-Battery (Minimum Viable Day) solver.
 *
 * Pure TypeScript: takes today's resolved schedule and returns concrete patch proposals
 * that the user previews and approves in one tap. Hard physiological guardrails
 * (such as lastFoodBy for dinner) are respected rather than silently pushed into bedtime.
 */

import type { DayPlan } from "./day";
import type { BlockCategory, ResolvedBlock, ResolvedDay } from "./schedule";
import type { BlockPatch } from "./validators";

export type ReplanShift = {
  blockId: number;
  title: string;
  category: BlockCategory;
  oldStart: number;
  newStart: number;
  deltaMinutes: number;
  patch: BlockPatch;
  reason: string;
};

export type ReplanResult = {
  shifts: ReplanShift[];
  deferred: { blockId: number; title: string; category: BlockCategory; reason: string }[];
  anchorMinute: number;
};

const FIXED_OR_PROTECTED: ReadonlySet<BlockCategory> = new Set(["sleep", "winddown"]);
const LOW_BATTERY_KEEP: ReadonlySet<BlockCategory> = new Set([
  "sleep",
  "light",
  "food",
  "winddown",
  "hygiene",
]);

/**
 * Re-anchors remaining uncompleted flexible blocks starting at `nowMinute`, keeping
 * their relative order, capping meals at `plan.personal.lastFoodBy`, and flagging blocks
 * that no longer fit before wind-down/bedtime.
 */
export function planResetFromNow(
  plan: DayPlan,
  day: ResolvedDay,
  nowMinute: number,
  completedIds: ReadonlySet<number>,
  bufferMinutes = 5,
): ReplanResult {
  const startFrom = Math.round(nowMinute);
  const lastFoodBy = plan.personal.lastFoodBy;
  const bedtime = plan.personal.bedtime;

  const remaining = day.entries.filter(
    (entry) =>
      !completedIds.has(entry.block.id) &&
      entry.block.anchor !== "clock" &&
      !FIXED_OR_PROTECTED.has(entry.block.category) &&
      entry.end > startFrom - 120,
  );

  // Only shift if the next uncompleted block has already started/slipped behind now.
  const firstPending = remaining[0];
  if (!firstPending || firstPending.start >= startFrom) {
    return { shifts: [], deferred: [], anchorMinute: startFrom };
  }

  let cursor = startFrom;
  const shifts: ReplanShift[] = [];
  const deferred: ReplanResult["deferred"] = [];

  for (const entry of remaining) {
    const duration = Math.max(0, entry.block.durationMinutes);
    const desiredStart = Math.max(cursor, entry.start);

    // Protect dinner-to-bed gap: never push a food block past lastFoodBy.
    if (entry.block.category === "food" && desiredStart + duration > lastFoodBy) {
      const cappedStart = Math.max(startFrom, lastFoodBy - duration);
      if (cappedStart + duration <= lastFoodBy) {
        const delta = Math.round(cappedStart - entry.start);
        if (Math.abs(delta) >= 5) {
          shifts.push({
            blockId: entry.block.id,
            title: entry.block.title,
            category: entry.block.category,
            oldStart: entry.start,
            newStart: cappedStart,
            deltaMinutes: delta,
            patch: { offsetMinutes: entry.block.offsetMinutes + delta },
            reason: "Capped to preserve dinner-to-bed gap.",
          });
        }
        cursor = cappedStart + duration + bufferMinutes;
      } else {
        deferred.push({
          blockId: entry.block.id,
          title: entry.block.title,
          category: entry.block.category,
          reason: "Would cut into your target dinner-to-bed gap.",
        });
      }
      continue;
    }

    if (desiredStart + duration > bedtime - 15) {
      deferred.push({
        blockId: entry.block.id,
        title: entry.block.title,
        category: entry.block.category,
        reason: "No room left before lights out.",
      });
      continue;
    }

    const delta = Math.round(desiredStart - entry.start);
    if (Math.abs(delta) >= 5) {
      shifts.push({
        blockId: entry.block.id,
        title: entry.block.title,
        category: entry.block.category,
        oldStart: entry.start,
        newStart: desiredStart,
        deltaMinutes: delta,
        patch: { offsetMinutes: entry.block.offsetMinutes + delta },
        reason: delta > 0 ? "Shifted to start after prior block." : "Pulled earlier.",
      });
    }
    cursor = desiredStart + duration + bufferMinutes;
  }

  return { shifts, deferred, anchorMinute: startFrom };
}

/**
 * Classifies today's blocks into the Minimum Viable Day core (light, food, sleep,
 * wind-down, hygiene, plus at most one short practice/movement anchor) and optional
 * blocks safe to skip on sick, travel, or high-fatigue days.
 */
export function minimumViableDay(entries: readonly ResolvedBlock[]): {
  keep: ResolvedBlock[];
  defer: ResolvedBlock[];
} {
  const keep: ResolvedBlock[] = [];
  const defer: ResolvedBlock[] = [];
  let keptPractice = false;

  for (const entry of entries) {
    if (LOW_BATTERY_KEEP.has(entry.block.category)) {
      keep.push(entry);
    } else if (
      !keptPractice &&
      (entry.block.category === "practice" || entry.block.category === "movement")
    ) {
      keptPractice = true;
      keep.push(entry);
    } else {
      defer.push(entry);
    }
  }

  return { keep, defer };
}
