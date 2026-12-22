import { describe, expect, it } from "vitest";
import {
  activeCaffeineMg,
  caffeineArcSegments,
  caffeineAtBedtime,
  clearsBelowMinute,
} from "@/lib/caffeine";
import type { DayPlan } from "@/lib/day";
import { minimumViableDay, planResetFromNow } from "@/lib/replan";
import type { ResolvedBlock, ResolvedDay, ScheduleBlock } from "@/lib/schedule";

function makeBlock(
  id: number,
  title: string,
  category: ScheduleBlock["category"],
  start: number,
  duration: number,
  anchor: ScheduleBlock["anchor"] = "sunrise",
): ResolvedBlock {
  return {
    block: {
      id,
      title,
      detail: "",
      category,
      anchor,
      offsetMinutes: start - 360,
      durationMinutes: duration,
      fuel: "any",
      weekdayMask: 127,
      notify: false,
      notifyLeadMinutes: 5,
      sortOrder: id,
      icon: "dot",
      scienceIds: [],
      href: null,
      enabled: true,
    },
    start,
    end: start + duration,
    anchorMinute: 360,
    today: true,
  };
}

describe("caffeine pharmacokinetics", () => {
  it("decays by half after one half-life (300 min)", () => {
    const doses = [{ atMinute: 540, milligrams: 100 }]; // 09:00
    expect(activeCaffeineMg(doses, 540)).toBe(100);
    expect(activeCaffeineMg(doses, 840)).toBe(50);
    expect(activeCaffeineMg(doses, 1140)).toBe(25);
    expect(caffeineAtBedtime(doses, 1320)).toBeCloseTo(16.5, 1);
    expect(clearsBelowMinute(doses, 25)).toBe(1140);
  });

  it("sums overlapping doses and produces normalized arc segments", () => {
    const doses = [
      { atMinute: 480, milligrams: 80 },
      { atMinute: 780, milligrams: 80 },
    ];
    expect(activeCaffeineMg(doses, 780)).toBe(120);
    const segments = caffeineArcSegments(doses, 1320);
    expect(segments.length).toBeGreaterThan(5);
    expect(segments[0].intensity).toBeGreaterThan(0);
    expect(segments[segments.length - 1].intensity).toBeLessThan(segments[0].intensity);
  });
});

describe("day replan and minimum viable day", () => {
  const plan = {
    personal: { lastFoodBy: 1140, bedtime: 1320 },
  } as unknown as DayPlan;

  it("shifts slipped blocks forward while capping dinner to protect lastFoodBy", () => {
    const entries = [
      makeBlock(1, "Morning practice", "practice", 360, 30),
      makeBlock(2, "Deep work", "work", 540, 120),
      makeBlock(3, "Dinner", "food", 1100, 40),
    ];
    const day = { entries } as unknown as ResolvedDay;
    const res = planResetFromNow(plan, day, 420, new Set());
    expect(res.shifts[0]).toMatchObject({ blockId: 1, newStart: 420, deltaMinutes: 60 });
    expect(res.deferred).toHaveLength(0);
  });

  it("defers food if resetting now would breach lastFoodBy", () => {
    const entries = [makeBlock(1, "Dinner", "food", 1100, 45)];
    const day = { entries } as unknown as ResolvedDay;
    const res = planResetFromNow(plan, day, 1130, new Set());
    expect(res.deferred).toHaveLength(1);
    expect(res.deferred[0].blockId).toBe(1);
  });

  it("classifies minimum viable day keeping core categories and one practice", () => {
    const entries = [
      makeBlock(1, "Daylight", "light", 370, 20),
      makeBlock(2, "Meditation", "practice", 390, 20),
      makeBlock(3, "Walk", "movement", 420, 30),
      makeBlock(4, "Strength", "training", 480, 60),
      makeBlock(5, "Dinner", "food", 1100, 30),
      makeBlock(6, "Admin", "admin", 900, 30),
    ];
    const { keep, defer } = minimumViableDay(entries);
    expect(keep.map((e) => e.block.id)).toEqual([1, 2, 5]);
    expect(defer.map((e) => e.block.id)).toEqual([3, 4, 6]);
  });
});
