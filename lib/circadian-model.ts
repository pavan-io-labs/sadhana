/**
 * Forger-Jewett-Kronauer (1999) human circadian pacemaker model.
 *
 * Pure TypeScript implementation of the coupled photic Process L (activated photoreceptor
 * fraction `n`) and van der Pol limit-cycle oscillator (`x`, `xc`) integrated via 4th-order
 * Runge-Kutta (RK4). Zero DB, zero React, zero dependencies.
 *
 * Reference: Forger DB, Jewett ME, Kronauer RE. A simpler model of the human circadian
 * pacemaker. J Biol Rhythms. 1999;14(6):532-537.
 */

import { wrapMinute } from "./time";

// Published Forger-99 canonical parameters.
const TAU_X = 24.2; // intrinsic period (hours)
const K = 0.55; // photic sensitivity coupling
const MU = 0.23; // oscillator stiffness
const G = 19.875; // drive gain
const ALPHA_0 = 0.16; // baseline forward rate (per minute)
const BETA = 0.013; // backward rate (per minute)
const I_0 = 9500; // half-saturation lux
const P = 0.6; // intensity exponent
const PHI_REF_MINUTES = 420; // DLMO occurs ~7h prior to CBTmin on average

export type LightScheduleParams = {
  /** Wake time in minutes from local midnight (e.g. 360 for 06:00). */
  wakeMinute: number;
  /** Bedtime in minutes from local midnight; may exceed 1440 (e.g. 1350 for 22:30). */
  bedtimeMinute: number;
  /** Local sunrise minute from midnight. */
  sunriseMinute: number;
  /** Local sunset minute from midnight. */
  sunsetMinute: number;
  /** Minutes shifted for bright morning outdoor light (-90..+90). */
  morningLightShiftMinutes?: number;
  /** Minutes shifted for evening dimming before bed (-90..+90). */
  eveningDimShiftMinutes?: number;
  /** Typical outdoor morning light intensity (lux). */
  morningLux?: number;
  /** Typical indoor daytime light intensity (lux). */
  indoorLux?: number;
  /** Typical evening dim-room light intensity (lux). */
  eveningLux?: number;
};

export type CircadianPoint = {
  minute: number;
  /** Oscillator x state (min near CBTmin, max ~12h later). */
  x: number;
  /** Predicted alertness proxy normalized to 0..1 (inverse of x, peaking ~10h after CBTmin). */
  alertness: number;
  lux: number;
};

export type CircadianProjection = {
  cbtMinMinute: number;
  dlmoMinute: number;
  amplitude: number;
  /** Hourly (24) curve spanning 00:00 through 23:00. */
  curve: CircadianPoint[];
};

export type TwinComparison = {
  baseline: CircadianProjection;
  projected: CircadianProjection;
  /** Signed minute shift in DLMO (negative = earlier melatonin window). */
  dlmoDeltaMinutes: number;
  /** Signed minute shift in CBTmin (negative = earlier circadian phase). */
  cbtMinDeltaMinutes: number;
  projectionDays: number;
};

const CBT_MIN_OFFSET_MINUTES = 58; // Forger-99: CBTmin occurs ~0.97h after min(x)

function luxAtMinute(modMinute: number, params: LightScheduleParams): number {
  const wake = wrapMinute(params.wakeMinute);
  const bed = wrapMinute(params.bedtimeMinute);
  const awake =
    bed > wake
      ? modMinute >= wake && modMinute < bed
      : modMinute >= wake || modMinute < bed;
  if (!awake) return 0;

  const morningShift = params.morningLightShiftMinutes ?? 0;
  const eveningShift = params.eveningDimShiftMinutes ?? 0;

  const mLux = params.morningLux ?? 8000;
  const iLux = params.indoorLux ?? 250;
  const eLux = params.eveningLux ?? 30;

  // Compare on unwrapped waking distance relative to wake, clamped inside [0, awakeDur]
  // so negative shifts move light to wake time instead of wrapping past midnight into sleep.
  const rel = ((modMinute - wake) % 1440 + 1440) % 1440;
  const awakeDur = ((bed - wake) % 1440 + 1440) % 1440;
  const sunriseRel = ((params.sunriseMinute - wake) % 1440 + 1440) % 1440;
  const outStartRel = Math.max(0, Math.min(awakeDur - 45, sunriseRel + morningShift));
  const outEndRel = outStartRel + 45;
  const dimRel = Math.max(0, Math.min(awakeDur, awakeDur - 120 + eveningShift));

  if (rel >= outStartRel && rel <= outEndRel) return mLux;
  if (rel >= dimRel) return eLux;
  if (modMinute >= params.sunriseMinute && modMinute <= params.sunsetMinute) return iLux;
  return eLux;
}

type State = [number, number, number]; // [x, xc, n]

function deriv(state: State, lux: number): State {
  const [x, xc, n] = state;
  // Forger-99 defines alpha and beta in min^-1; G is calibrated for min^-1 alpha.
  const alphaMin = ALPHA_0 * Math.pow(Math.max(0, lux) / I_0, P);
  const dn = 60 * (alphaMin * (1 - n) - BETA * n);

  const bHat = G * alphaMin * (1 - n);
  const bDrive = bHat * (1 - 0.4 * x) * (1 - 0.4 * xc);

  const freq = 24 / (0.99669 * TAU_X);
  const dx = (Math.PI / 12) * (xc + bDrive);
  const dxc =
    (Math.PI / 12) *
    (MU * (xc - (4 / 3) * Math.pow(xc, 3)) -
      x * (freq * freq + K * bDrive));

  return [dx, dxc, dn];
}

function stepRk4(state: State, tHour: number, dt: number, params: LightScheduleParams): State {
  const luxAt = (th: number) => luxAtMinute(wrapMinute(th * 60), params);
  const add = (a: State, b: State, s: number): State => [
    a[0] + b[0] * s,
    a[1] + b[1] * s,
    a[2] + b[2] * s,
  ];
  const k1 = deriv(state, luxAt(tHour));
  const k2 = deriv(add(state, k1, dt / 2), luxAt(tHour + dt / 2));
  const k3 = deriv(add(state, k2, dt / 2), luxAt(tHour + dt / 2));
  const k4 = deriv(add(state, k3, dt), luxAt(tHour + dt));

  const next: State = [
    state[0] + (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
    state[1] + (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
    Math.min(1, Math.max(0, state[2] + (dt / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]))),
  ];
  // Guard against extreme lux step stiffness.
  if (!Number.isFinite(next[0]) || !Number.isFinite(next[1])) return state;
  return next;
}

function extractProjection(samples: { hour: number; x: number; xc: number; lux: number }[]): CircadianProjection {
  let minIdx = 0;
  let maxAmp = 0;
  for (let i = 0; i < samples.length; i++) {
    if (samples[i].x < samples[minIdx].x) minIdx = i;
    const amp = Math.hypot(samples[i].x, samples[i].xc);
    if (amp > maxAmp) maxAmp = amp;
  }

  const cbtMinMinute = wrapMinute(Math.round((samples[minIdx].hour % 24) * 60) + CBT_MIN_OFFSET_MINUTES);
  const dlmoMinute = wrapMinute(cbtMinMinute - PHI_REF_MINUTES);

  // Sample hourly curve 0..23
  const minX = Math.min(...samples.map((s) => s.x));
  const maxX = Math.max(...samples.map((s) => s.x));
  const span = Math.max(0.001, maxX - minX);

  const curve: CircadianPoint[] = [];
  for (let h = 0; h < 24; h++) {
    const match =
      samples.find((s) => Math.abs((s.hour % 24) - h) < 0.11) ?? samples[0];
    // Core body temp / alertness is inversely related to oscillator x (peaks opposite CBTmin).
    const alertness = Math.round(((match.x - minX) / span) * 100) / 100;
    curve.push({
      minute: h * 60,
      x: Math.round(match.x * 1000) / 1000,
      alertness,
      lux: Math.round(match.lux),
    });
  }

  return {
    cbtMinMinute,
    dlmoMinute,
    amplitude: Math.round(maxAmp * 100) / 100,
    curve,
  };
}

function signedCircularDelta(fromMin: number, toMin: number): number {
  let diff = wrapMinute(toMin) - wrapMinute(fromMin);
  if (diff > 720) diff -= 1440;
  if (diff < -720) diff += 1440;
  return Math.round(diff);
}

/**
 * Simulates a steady-state baseline circadian phase and compares it to a perturbed
 * "what-if" light schedule over `projectionDays` (default 5 days).
 */
export function simulateCircadianTwin(
  base: LightScheduleParams,
  overrides: Pick<
    LightScheduleParams,
    "morningLightShiftMinutes" | "eveningDimShiftMinutes" | "morningLux"
  > = {},
  projectionDays = 5,
): TwinComparison {
  const dt = 0.2; // 12-minute RK4 step for fast, crisp client interactivity
  const burnInDays = 14;

  let state: State = [-0.8, 0.2, 0.1];
  let t = 0;
  for (let i = 0; i < Math.round((burnInDays * 24) / dt); i++) {
    state = stepRk4(state, t, dt, base);
    t += dt;
  }

  const baseState: State = [...state];
  const totalSteps = Math.round((projectionDays * 24) / dt);
  const captureFrom = totalSteps - Math.round(24 / dt);

  // Integrate both schedules over the exact same projection window from baseState
  // so zero overrides yields an exact zero phase delta.
  const runArm = (params: LightScheduleParams) => {
    let s: State = [...baseState];
    let ht = t;
    const samples: { hour: number; x: number; xc: number; lux: number }[] = [];
    for (let i = 0; i < totalSteps; i++) {
      if (i >= captureFrom) {
        samples.push({
          hour: ht,
          x: s[0],
          xc: s[1],
          lux: luxAtMinute(wrapMinute(ht * 60), params),
        });
      }
      s = stepRk4(s, ht, dt, params);
      ht += dt;
    }
    return extractProjection(samples);
  };

  const baseline = runArm(base);
  const projected = runArm({ ...base, ...overrides });

  return {
    baseline,
    projected,
    dlmoDeltaMinutes: signedCircularDelta(baseline.dlmoMinute, projected.dlmoMinute),
    cbtMinDeltaMinutes: signedCircularDelta(baseline.cbtMinMinute, projected.cbtMinMinute),
    projectionDays,
  };
}
