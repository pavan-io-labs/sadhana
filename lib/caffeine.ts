/**
 * First-order caffeine pharmacokinetics.
 *
 * Models circulating milligrams across the day using a configurable half-life
 * (default 300 minutes / 5 hours). Pure TypeScript, zero I/O, zero dependencies.
 */

export type CaffeineDose = {
  atMinute: number;
  milligrams: number;
  source?: string;
};

export const DEFAULT_HALF_LIFE_MINUTES = 300;

/** Total circulating caffeine (mg) at `atMinute`, rounded to 1 decimal place. */
export function activeCaffeineMg(
  doses: readonly CaffeineDose[],
  atMinute: number,
  halfLifeMinutes = DEFAULT_HALF_LIFE_MINUTES,
): number {
  if (halfLifeMinutes <= 0 || doses.length === 0) return 0;
  let total = 0;
  for (const dose of doses) {
    if (dose.milligrams <= 0 || atMinute < dose.atMinute) continue;
    const elapsed = atMinute - dose.atMinute;
    total += dose.milligrams * Math.pow(0.5, elapsed / halfLifeMinutes);
  }
  return Math.round(total * 10) / 10;
}

/** Circulating caffeine (mg) remaining at lights out. */
export function caffeineAtBedtime(
  doses: readonly CaffeineDose[],
  bedtimeMinute: number,
  halfLifeMinutes = DEFAULT_HALF_LIFE_MINUTES,
): number {
  return activeCaffeineMg(doses, bedtimeMinute, halfLifeMinutes);
}

/** Earliest minute after the last dose where circulating caffeine drops below `thresholdMg`. */
export function clearsBelowMinute(
  doses: readonly CaffeineDose[],
  thresholdMg = 25,
  halfLifeMinutes = DEFAULT_HALF_LIFE_MINUTES,
): number | null {
  if (doses.length === 0) return null;
  const start = Math.max(...doses.map((d) => d.atMinute));
  if (activeCaffeineMg(doses, start, halfLifeMinutes) <= thresholdMg) return start;
  for (let m = start + 15; m <= start + 1440; m += 15) {
    if (activeCaffeineMg(doses, m, halfLifeMinutes) <= thresholdMg) return m;
  }
  return start + 1440;
}

export type CaffeineSegment = {
  from: number;
  to: number;
  mg: number;
  /** Normalized 0..1 intensity relative to peak dose for SVG opacity. */
  intensity: number;
};

/**
 * Sampled decay segments from the earliest dose through `endMinute` (typically bedtime),
 * used to draw a subtle tapering arc on the Day Ring.
 */
export function caffeineArcSegments(
  doses: readonly CaffeineDose[],
  endMinute: number,
  halfLifeMinutes = DEFAULT_HALF_LIFE_MINUTES,
  stepMinutes = 30,
): CaffeineSegment[] {
  if (doses.length === 0) return [];
  const start = Math.min(...doses.map((d) => d.atMinute));
  if (endMinute <= start) return [];

  const samples: { at: number; mg: number }[] = [];
  let peak = 0;
  for (let m = start; m <= endMinute; m += stepMinutes) {
    const mg = activeCaffeineMg(doses, m, halfLifeMinutes);
    if (mg > peak) peak = mg;
    samples.push({ at: m, mg });
  }
  if (peak <= 0) return [];

  const out: CaffeineSegment[] = [];
  for (let i = 0; i < samples.length - 1; i++) {
    const current = samples[i];
    if (current.mg < 5) continue;
    out.push({
      from: current.at,
      to: samples[i + 1].at,
      mg: current.mg,
      intensity: Math.min(1, Math.max(0.08, current.mg / peak)),
    });
  }
  return out;
}
