/**
 * Pure N-of-1 crossover self-experimentation engine.
 *
 * Pre-registered protocols, deterministic A/B day schedule assignment, and paired
 * sign-flip permutation statistics (exact 2^n enumeration for n <= 12; seeded Monte
 * Carlo for larger samples). Zero DB, zero React, zero dependencies.
 */

export type ExperimentMetric =
  | "sleepMinutes"
  | "pvtMedianRt"
  | "restingHr"
  | "sleepQuality"
  | "energy";

export type ExperimentProtocol = {
  slug: string;
  title: string;
  hypothesis: string;
  armA: string;
  armB: string;
  outcomeMetric: ExperimentMetric;
  unit: string;
  /** True when a smaller metric value represents improvement (e.g. PVT RT, resting HR). */
  lowerIsBetter: boolean;
  defaultDays: number;
};

export const EXPERIMENT_PROTOCOLS: readonly ExperimentProtocol[] = [
  {
    slug: "caffeine-cutoff",
    title: "Caffeine cutoff: 8h vs 10h",
    hypothesis: "Stopping caffeine 10 hours before lights out reduces sleep loss and next-day PVT latency.",
    armA: "Stop 8h before bed",
    armB: "Stop 10h before bed",
    outcomeMetric: "pvtMedianRt",
    unit: "ms",
    lowerIsBetter: true,
    defaultDays: 14,
  },
  {
    slug: "dinner-gap",
    title: "Dinner gap: 2h vs 4h",
    hypothesis: "Finishing dinner 4 hours before lights out lowers overnight resting heart rate.",
    armA: "2h before bed",
    armB: "4h before bed",
    outcomeMetric: "restingHr",
    unit: "bpm",
    lowerIsBetter: true,
    defaultDays: 14,
  },
  {
    slug: "nsdr-afternoon",
    title: "Afternoon NSDR: 20m vs control",
    hypothesis: "A 20-minute Yoga Nidra session mid-afternoon improves self-rated energy.",
    armA: "No NSDR",
    armB: "20 min NSDR",
    outcomeMetric: "energy",
    unit: "/5",
    lowerIsBetter: false,
    defaultDays: 14,
  },
  {
    slug: "morning-light",
    title: "Morning daylight: 20m vs indoor",
    hypothesis: "20 minutes of outdoor light within an hour of waking increases sleep quality.",
    armA: "Indoor light only",
    armB: "20 min outdoors",
    outcomeMetric: "sleepQuality",
    unit: "/5",
    lowerIsBetter: false,
    defaultDays: 14,
  },
];

export function protocolBySlug(slug: string): ExperimentProtocol | undefined {
  return EXPERIMENT_PROTOCOLS.find((p) => p.slug === slug);
}

export function metricUnit(metric: ExperimentMetric): string {
  switch (metric) {
    case "sleepMinutes":
      return "min";
    case "pvtMedianRt":
      return "ms";
    case "restingHr":
      return "bpm";
    case "sleepQuality":
    case "energy":
      return "/5";
  }
}

export type DailyMetricSource = {
  sleepMinutes: number | null;
  pvtMedianRt: number | null;
  restingHr: number | null;
  sleepQuality: number | null;
  energy: number | null;
};

/** Pulls today's already-logged observation matching an experiment outcome metric. */
export function resolveSuggestedMetricValue(
  metric: ExperimentMetric,
  source: DailyMetricSource,
): number | null {
  const raw = source[metric];
  if (raw === null || raw === undefined || !Number.isFinite(raw)) return null;
  return Math.round(raw * 10) / 10;
}

/** Counterbalanced ABBA blocks of 2 days to minimize drift and weekday confounding. */
export function assignedArmForDay(dayOffset: number): "A" | "B" {
  const idx = Math.max(0, Math.floor(dayOffset)) % 4;
  return idx === 0 || idx === 3 ? "A" : "B";
}

export type ArmSample = {
  date: string;
  arm: "A" | "B";
  value: number;
};

export type ExperimentAnalysis = {
  countA: number;
  countB: number;
  pairs: number;
  meanA: number | null;
  meanB: number | null;
  /** mean(B) - mean(A) across paired observations. */
  meanDiff: number | null;
  /** Paired Cohen's dz = meanDiff / sdDiff. */
  effectSizeDz: number | null;
  /** Two-sided permutation p-value. */
  pValue: number | null;
  verdict: "insufficient" | "directional" | "supported";
  favorsArm: "A" | "B" | "none";
};

function mean(xs: readonly number[]): number {
  return xs.reduce((s, x) => s + x, 0) / xs.length;
}

/** Deterministic Mulberry32 PRNG for reproducible permutation tests when n > 12. */
function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function analyzeCrossover(
  samples: readonly ArmSample[],
  lowerIsBetter: boolean,
): ExperimentAnalysis {
  const aList = samples.filter((s) => s.arm === "A").sort((x, y) => x.date.localeCompare(y.date));
  const bList = samples.filter((s) => s.arm === "B").sort((x, y) => x.date.localeCompare(y.date));
  const pairs = Math.min(aList.length, bList.length);

  if (pairs === 0) {
    return {
      countA: aList.length,
      countB: bList.length,
      pairs: 0,
      meanA: aList.length > 0 ? Math.round(mean(aList.map((s) => s.value)) * 100) / 100 : null,
      meanB: bList.length > 0 ? Math.round(mean(bList.map((s) => s.value)) * 100) / 100 : null,
      meanDiff: null,
      effectSizeDz: null,
      pValue: null,
      verdict: "insufficient",
      favorsArm: "none",
    };
  }

  const diffs: number[] = [];
  for (let i = 0; i < pairs; i++) {
    diffs.push(bList[i].value - aList[i].value);
  }

  const meanA = mean(aList.slice(0, pairs).map((s) => s.value));
  const meanB = mean(bList.slice(0, pairs).map((s) => s.value));
  const meanDiff = mean(diffs);

  const variance =
    pairs > 1 ? diffs.reduce((s, d) => s + (d - meanDiff) ** 2, 0) / (pairs - 1) : 0;
  const sd = Math.sqrt(variance);
  const effectSizeDz = sd > 0 ? meanDiff / sd : 0;

  let pValue: number | null = null;
  if (pairs >= 4) {
    const absObs = Math.abs(meanDiff);
    if (pairs <= 12) {
      const total = 1 << pairs;
      let extreme = 0;
      for (let mask = 0; mask < total; mask++) {
        let sum = 0;
        for (let i = 0; i < pairs; i++) {
          sum += (mask >> i) & 1 ? -diffs[i] : diffs[i];
        }
        if (Math.abs(sum / pairs) >= absObs - 1e-12) extreme += 1;
      }
      pValue = extreme / total;
    } else {
      const rng = seededRng(20261221 + pairs);
      const trials = 2000;
      let extreme = 0;
      for (let t = 0; t < trials; t++) {
        let sum = 0;
        for (let i = 0; i < pairs; i++) {
          sum += rng() < 0.5 ? -diffs[i] : diffs[i];
        }
        if (Math.abs(sum / pairs) >= absObs - 1e-12) extreme += 1;
      }
      pValue = (extreme + 1) / (trials + 1);
    }
  }

  const favorsArm: "A" | "B" | "none" =
    Math.abs(meanDiff) < 1e-9
      ? "none"
      : lowerIsBetter
        ? meanDiff < 0
          ? "B"
          : "A"
        : meanDiff > 0
          ? "B"
          : "A";

  const verdict: ExperimentAnalysis["verdict"] =
    pairs < 4 || pValue === null
      ? "insufficient"
      : pValue < 0.05
        ? "supported"
        : "directional";

  return {
    countA: aList.length,
    countB: bList.length,
    pairs,
    meanA: Math.round(meanA * 100) / 100,
    meanB: Math.round(meanB * 100) / 100,
    meanDiff: Math.round(meanDiff * 100) / 100,
    effectSizeDz: Math.round(effectSizeDz * 100) / 100,
    pValue: pValue !== null ? Math.round(pValue * 1000) / 1000 : null,
    verdict,
    favorsArm,
  };
}
