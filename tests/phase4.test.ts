import { describe, expect, it } from "vitest";
import {
  metricUnit,
  resolveSuggestedMetricValue,
  type DailyMetricSource,
} from "@/lib/experiments";

describe("phase 4 experiment helpers", () => {
  const source: DailyMetricSource = {
    sleepMinutes: 446.44,
    pvtMedianRt: 248.72,
    restingHr: 56,
    sleepQuality: 4,
    energy: null,
  };

  it("maps every experiment outcome metric to its display unit", () => {
    expect(metricUnit("sleepMinutes")).toBe("min");
    expect(metricUnit("pvtMedianRt")).toBe("ms");
    expect(metricUnit("restingHr")).toBe("bpm");
    expect(metricUnit("sleepQuality")).toBe("/5");
    expect(metricUnit("energy")).toBe("/5");
  });

  it("rounds finite daily metric values for one-click autofill and returns null when missing", () => {
    expect(resolveSuggestedMetricValue("sleepMinutes", source)).toBe(446.4);
    expect(resolveSuggestedMetricValue("pvtMedianRt", source)).toBe(248.7);
    expect(resolveSuggestedMetricValue("restingHr", source)).toBe(56);
    expect(resolveSuggestedMetricValue("sleepQuality", source)).toBe(4);
    expect(resolveSuggestedMetricValue("energy", source)).toBeNull();
    expect(
      resolveSuggestedMetricValue("pvtMedianRt", { ...source, pvtMedianRt: Number.NaN }),
    ).toBeNull();
  });
});
