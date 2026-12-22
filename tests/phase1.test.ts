import { describe, expect, it } from "vitest";
import { INSIGHT_PUZZLES } from "@/data/puzzles";
import { signSessionToken, timingSafeEqualStr, verifySessionToken } from "@/lib/auth";
import { generateMultiDayIcs } from "@/lib/ics";
import { computeForgivingStreaks, pearsonRegression } from "@/lib/insights";
import { classifyEvidence } from "@/lib/literature";
import { parseQuickLog } from "@/lib/quicklog";
import { scoreNback, scorePvt } from "@/lib/scoring";
import { sleepDurationMinutes } from "@/lib/time";

describe("sleepDurationMinutes", () => {
  it("handles pre-midnight, post-midnight (>1440), and negative bedtimes", () => {
    expect(sleepDurationMinutes(1380, 390)).toBe(450); // 23:00 -> 06:30
    expect(sleepDurationMinutes(1470, 360)).toBe(330); // 00:30 -> 06:00
    expect(sleepDurationMinutes(-60, 390)).toBe(450); // -01:00 -> 06:30
    expect(sleepDurationMinutes(60, 480)).toBe(420); // 01:00 -> 08:00
  });
});

describe("PVT & N-Back scoring fixes", () => {
  it("computes exact even-length median and slowest10 in scorePvt", () => {
    const m = scorePvt([
      { rt: 200, lapse: false },
      { rt: 220, lapse: false },
      { rt: 260, lapse: false },
      { rt: 400, lapse: false },
    ]);
    expect(m.medianRt).toBe(240);
    expect(m.slowest10).toBe(400);
  });

  it("uses Hautus log-linear correction in scoreNback", () => {
    const perfect = scoreNback(20, 0, 0, 20, 3);
    expect(perfect.dPrime).toBeGreaterThan(3);
    expect(perfect.dPrime).toBeLessThan(4.5); // far less extreme than 0.999 clamping (~6.18)
  });
});

describe("classifyEvidence", () => {
  it("avoids false positives on infarction and peer-reviewed", () => {
    expect(classifyEvidence("Acute myocardial infarction biomarkers", "A peer-reviewed study")).toBe("other");
    expect(classifyEvidence("Sleep restriction effects", "Cohort analysis", ["Journal Article"])).toBe("other");
  });

  it("detects structured publication types and valid RCT phrasing", () => {
    expect(classifyEvidence("Caffeine and sleep", "", ["Meta-Analysis"])).toBe("meta-analysis");
    expect(classifyEvidence("Yoga nidra trial", "A randomized controlled trial of NSDR")).toBe("rct");
    expect(classifyEvidence("Light exposure", "", ["Systematic Review"])).toBe("systematic-review");
  });
});

describe("Insights helpers", () => {
  it("computes Pearson regression for sleep vs PVT", () => {
    const stats = pearsonRegression([
      { date: "2026-12-01", sleepHours: 5, pvtMedianRt: 320 },
      { date: "2026-12-02", sleepHours: 6, pvtMedianRt: 280 },
      { date: "2026-12-03", sleepHours: 7, pvtMedianRt: 245 },
      { date: "2026-12-04", sleepHours: 8, pvtMedianRt: 215 },
    ]);
    expect(stats).not.toBeNull();
    expect(stats!.r).toBeLessThan(-0.95);
    expect(stats!.slope).toBeLessThan(0);
  });

  it("computes forgiving streaks without breaking on an empty today", () => {
    const streak = computeForgivingStreaks([
      { date: "2026-12-15", done: 8, total: 10, ratio: 0.8 },
      { date: "2026-12-16", done: 7, total: 10, ratio: 0.7 },
      { date: "2026-12-17", done: 2, total: 10, ratio: 0.2 },
      { date: "2026-12-18", done: 9, total: 10, ratio: 0.9 },
      { date: "2026-12-19", done: 8, total: 10, ratio: 0.8 },
      { date: "2026-12-20", done: 7, total: 10, ratio: 0.7 },
      { date: "2026-12-21", done: 0, total: 10, ratio: 0 },
    ]);
    expect(streak.currentStreak).toBe(3);
    expect(streak.bestStreak).toBe(3);
    expect(streak.last7ActiveDays).toBe(5);
    expect(streak.weeklyTargetMet).toBe(true);
  });
});

describe("parseQuickLog", () => {
  it("parses caffeine, hydration, meal, hr, sleep, and navigation commands", () => {
    expect(parseQuickLog("coffee 9:30", 600)).toMatchObject({
      kind: "caffeine",
      source: "coffee",
      milligrams: 80,
      atMinute: 570,
    });
    expect(parseQuickLog("500ml", 600)).toMatchObject({ kind: "hydration", addMilliliters: 500 });
    expect(parseQuickLog("1.5l", 600)).toMatchObject({ kind: "hydration", addMilliliters: 1500 });
    expect(parseQuickLog("lunch 4 13:15", 600)).toMatchObject({
      kind: "meal",
      mealKind: "lunch",
      size: 4,
      atMinute: 795,
    });
    expect(parseQuickLog("hr 54", 600)).toMatchObject({ kind: "hr", restingHr: 54 });
    expect(parseQuickLog("sleep 23:15-6:30", 600)).toMatchObject({
      kind: "sleep",
      sleepMinute: 1395,
      wakeMinute: 390,
    });
    expect(parseQuickLog("pvt", 600)).toMatchObject({ kind: "navigate", href: "/mindgym/pvt" });
    expect(parseQuickLog("   ", 600)).toBeNull();
  });
});

describe("Auth session signing", () => {
  it("signs, verifies, and rejects tampered/expired tokens", async () => {
    const token = await signSessionToken("my-secret", 1000);
    expect(await verifySessionToken(token, "my-secret", 1010)).toBe(true);
    expect(await verifySessionToken(token, "wrong-secret", 1010)).toBe(false);
    expect(await verifySessionToken(`${token}x`, "my-secret", 1010)).toBe(false);
    expect(await verifySessionToken(token, "my-secret", 1000 + 60 * 60 * 24 * 31)).toBe(false);
    expect(timingSafeEqualStr("abc", "abc")).toBe(true);
    expect(timingSafeEqualStr("abc", "abd")).toBe(false);
  });
});

describe("ICS multi-day export & puzzle uniqueness", () => {
  it("wraps negative and post-midnight minutes onto neighbouring dates", () => {
    const ics = generateMultiDayIcs(
      [
        {
          date: { year: 2026, month: 12, day: 21 },
          blocks: [
            { title: "Pre-midnight prep", startMinute: -30, durationMinutes: 30 },
            { title: "Late wind-down", startMinute: 1450, durationMinutes: 20 },
          ],
        },
      ],
      "Asia/Kolkata",
    );
    expect(ics).toContain("DTSTART;TZID=Asia/Kolkata:20261220T233000");
    expect(ics).toContain("DTSTART;TZID=Asia/Kolkata:20261222T001000");
  });

  it("has no duplicate puzzle ids or identical puzzle texts", () => {
    const ids = new Set(INSIGHT_PUZZLES.map((p) => p.id));
    const texts = new Set(INSIGHT_PUZZLES.map((p) => p.text.trim().toLowerCase()));
    expect(ids.size).toBe(INSIGHT_PUZZLES.length);
    expect(texts.size).toBe(INSIGHT_PUZZLES.length);
  });
});
