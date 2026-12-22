import { describe, expect, it } from "vitest";
import { simulateCircadianTwin } from "@/lib/circadian-model";
import {
  analyzeCrossover,
  assignedArmForDay,
  EXPERIMENT_PROTOCOLS,
  protocolBySlug,
} from "@/lib/experiments";

describe("lib/circadian-model", () => {
  const baseSchedule = {
    wakeMinute: 360, // 06:00
    bedtimeMinute: 1350, // 22:30
    sunriseMinute: 375, // 06:15
    sunsetMinute: 1110, // 18:30
  };

  it("produces a finite 24-hour curve with DLMO ~7h prior to CBTmin", () => {
    const res = simulateCircadianTwin(baseSchedule);

    expect(res.baseline.curve).toHaveLength(24);
    expect(res.projected.curve).toHaveLength(24);
    expect(Number.isFinite(res.baseline.amplitude)).toBe(true);
    expect(res.baseline.amplitude).toBeGreaterThan(0.5);
    expect(res.baseline.amplitude).toBeLessThan(2.5);

    const diff = ((res.baseline.cbtMinMinute - res.baseline.dlmoMinute) % 1440 + 1440) % 1440;
    expect(diff).toBe(420);

    for (const pt of res.baseline.curve) {
      expect(Number.isFinite(pt.x)).toBe(true);
      expect(Number.isFinite(pt.alertness)).toBe(true);
      expect(pt.alertness).toBeGreaterThanOrEqual(0);
      expect(pt.alertness).toBeLessThanOrEqual(1);
    }
  });

  it("returns zero shift when overrides are empty or baseline", () => {
    const res = simulateCircadianTwin(baseSchedule, {});
    expect(res.dlmoDeltaMinutes).toBe(0);
    expect(res.cbtMinDeltaMinutes).toBe(0);
  });

  it("phase-advances DLMO and CBTmin with earlier bright morning light", () => {
    const res = simulateCircadianTwin(
      baseSchedule,
      {
        morningLightShiftMinutes: -60,
        eveningDimShiftMinutes: -45,
        morningLux: 15000,
      },
      5,
    );
    expect(Number.isFinite(res.dlmoDeltaMinutes)).toBe(true);
    expect(res.dlmoDeltaMinutes).toBeLessThanOrEqual(0);
    expect(res.cbtMinDeltaMinutes).toBe(res.dlmoDeltaMinutes);
  });
});

describe("lib/experiments", () => {
  it("exposes pre-registered protocols lookup", () => {
    expect(EXPERIMENT_PROTOCOLS.length).toBeGreaterThanOrEqual(4);
    expect(protocolBySlug("caffeine-cutoff")?.lowerIsBetter).toBe(true);
    expect(protocolBySlug("nsdr-afternoon")?.lowerIsBetter).toBe(false);
    expect(protocolBySlug("does-not-exist")).toBeUndefined();
  });

  it("assigns counterbalanced ABBA arms across 4-day cycles", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7].map(assignedArmForDay)).toEqual([
      "A",
      "B",
      "B",
      "A",
      "A",
      "B",
      "B",
      "A",
    ]);
  });

  it("reports insufficient evidence when fewer than 4 pairs exist", () => {
    const res = analyzeCrossover(
      [
        { date: "2026-12-01", arm: "A", value: 260 },
        { date: "2026-12-02", arm: "B", value: 240 },
        { date: "2026-12-03", arm: "B", value: 238 },
        { date: "2026-12-04", arm: "A", value: 262 },
      ],
      true,
    );
    expect(res.pairs).toBe(2);
    expect(res.pValue).toBeNull();
    expect(res.verdict).toBe("insufficient");
  });

  it("detects supported improvement with exact sign-flip permutation p < 0.05", () => {
    const samples = [
      { date: "2026-12-01", arm: "A" as const, value: 270 },
      { date: "2026-12-02", arm: "B" as const, value: 235 },
      { date: "2026-12-03", arm: "B" as const, value: 230 },
      { date: "2026-12-04", arm: "A" as const, value: 268 },
      { date: "2026-12-05", arm: "A" as const, value: 272 },
      { date: "2026-12-06", arm: "B" as const, value: 238 },
      { date: "2026-12-07", arm: "B" as const, value: 234 },
      { date: "2026-12-08", arm: "A" as const, value: 269 },
      { date: "2026-12-09", arm: "A" as const, value: 275 },
      { date: "2026-12-10", arm: "B" as const, value: 232 },
      { date: "2026-12-11", arm: "B" as const, value: 229 },
      { date: "2026-12-12", arm: "A" as const, value: 271 },
    ];
    const lowerBetter = analyzeCrossover(samples, true);
    expect(lowerBetter.pairs).toBe(6);
    expect(lowerBetter.favorsArm).toBe("B");
    expect(lowerBetter.pValue).toBeLessThan(0.05);
    expect(lowerBetter.verdict).toBe("supported");
    expect(lowerBetter.effectSizeDz).toBeLessThan(0);

    // Flipping polarity flips favored arm while preserving p-value magnitude.
    const higherBetter = analyzeCrossover(samples, false);
    expect(higherBetter.favorsArm).toBe("A");
    expect(higherBetter.pValue).toBe(lowerBetter.pValue);
  });

  it("uses deterministic seeded Monte Carlo for pairs > 12", () => {
    const samples = Array.from({ length: 14 }, (_, i) => {
      const dayA = String(i * 2 + 1).padStart(2, "0");
      const dayB = String(i * 2 + 2).padStart(2, "0");
      return [
        { date: `2026-11-${dayA}`, arm: "A" as const, value: 3 + (i % 2) * 0.2 },
        { date: `2026-11-${dayB}`, arm: "B" as const, value: 4.1 + (i % 3) * 0.1 },
      ];
    }).flat();

    const first = analyzeCrossover(samples, false);
    const second = analyzeCrossover(samples, false);
    expect(first.pairs).toBe(14);
    expect(first).toEqual(second);
    expect(first.favorsArm).toBe("B");
    expect(first.verdict).toBe("supported");
  });
});
