/**
 * Pure statistical and streak helpers for the Insights dashboard.
 *
 * No DB, no React, directly unit-testable.
 */

export type SleepPvtPoint = {
  date: string;
  sleepHours: number;
  pvtMedianRt: number;
};

export type RegressionStats = {
  n: number;
  r: number;
  slope: number;
  intercept: number;
};

/** Ordinary least-squares regression and Pearson correlation. Null when n < 3 or zero variance. */
export function pearsonRegression(points: readonly SleepPvtPoint[]): RegressionStats | null {
  const n = points.length;
  if (n < 3) return null;

  const meanX = points.reduce((s, p) => s + p.sleepHours, 0) / n;
  const meanY = points.reduce((s, p) => s + p.pvtMedianRt, 0) / n;

  let cov = 0;
  let varX = 0;
  let varY = 0;
  for (const p of points) {
    const dx = p.sleepHours - meanX;
    const dy = p.pvtMedianRt - meanY;
    cov += dx * dy;
    varX += dx * dx;
    varY += dy * dy;
  }

  if (varX === 0 || varY === 0) return null;

  const r = cov / Math.sqrt(varX * varY);
  const slope = cov / varX;
  const intercept = meanY - slope * meanX;

  return {
    n,
    r: Math.round(r * 100) / 100,
    slope: Math.round(slope * 10) / 10,
    intercept: Math.round(intercept * 10) / 10,
  };
}

export type ForgivingStreakSummary = {
  /** Consecutive calendar days ending on the most recent active day with >= threshold completion. */
  currentStreak: number;
  /** Best consecutive day streak within the provided history. */
  bestStreak: number;
  /** Number of days meeting threshold in the most recent 7-day window. */
  last7ActiveDays: number;
  /** True when the user hit the forgiving weekly rhythm (5 of 7 days). */
  weeklyTargetMet: boolean;
};

export type HeatmapDay = {
  date: string;
  done: number;
  total: number;
  /** 0..1 completion fraction, or 0 when no blocks were logged. */
  ratio: number;
};

/**
 * Computes forgiving streaks:
 * - Allows 1 missed day inside a rolling 7-day rhythm (5/7 = weekly rhythm intact).
 * - Reports both strict daily streak (days >= threshold) and best streak.
 */
export function computeForgivingStreaks(
  days: readonly HeatmapDay[],
  threshold = 0.6,
): ForgivingStreakSummary {
  const ordered = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const hit = (d: HeatmapDay) => d.total > 0 && d.ratio >= threshold;

  let bestStreak = 0;
  let run = 0;
  for (const d of ordered) {
    if (hit(d)) {
      run += 1;
      if (run > bestStreak) bestStreak = run;
    } else {
      run = 0;
    }
  }

  // Allow today to still be in progress without breaking yesterday's active streak.
  let currentStreak = 0;
  let end = ordered.length - 1;
  if (end >= 0 && !hit(ordered[end]) && ordered[end].done === 0) {
    end -= 1;
  }
  for (let i = end; i >= 0; i--) {
    if (hit(ordered[i])) currentStreak += 1;
    else break;
  }

  const last7 = ordered.slice(-7);
  const last7ActiveDays = last7.filter(hit).length;

  return {
    currentStreak,
    bestStreak,
    last7ActiveDays,
    weeklyTargetMet: last7ActiveDays >= 5,
  };
}
