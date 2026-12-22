"use client";

/**
 * Interactive Circadian Phase Twin card powered by the Forger-99 ODE in lib/circadian-model.ts.
 * Displays projected DLMO (melatonin onset) and CBTmin with "what-if" light sliders.
 */

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { simulateCircadianTwin } from "@/lib/circadian-model";
import { formatClock, formatSignedDuration } from "@/lib/time";

function curvePath(values: readonly number[], width: number, height: number, pad: number): string {
  if (values.length === 0) return "";
  const w = width - pad * 2;
  const h = height - pad * 2;
  return values
    .map((v, i) => {
      const x = pad + (i / Math.max(1, values.length - 1)) * w;
      const y = pad + (1 - v) * h;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

export function CircadianTwin({
  wakeMinute,
  bedtimeMinute,
  sunriseMinute,
  sunsetMinute,
  clock24h,
}: {
  wakeMinute: number;
  bedtimeMinute: number;
  sunriseMinute: number;
  sunsetMinute: number;
  clock24h: boolean;
}) {
  const [morningShift, setMorningShift] = useState(0);
  const [eveningShift, setEveningShift] = useState(0);
  const [morningLux, setMorningLux] = useState(8000);

  const twin = useMemo(
    () =>
      simulateCircadianTwin(
        { wakeMinute, bedtimeMinute, sunriseMinute, sunsetMinute },
        {
          morningLightShiftMinutes: morningShift,
          eveningDimShiftMinutes: eveningShift,
          morningLux,
        },
        5,
      ),
    [wakeMinute, bedtimeMinute, sunriseMinute, sunsetMinute, morningShift, eveningShift, morningLux],
  );

  const clock = (m: number) => formatClock(m, { hour24: clock24h });
  const basePath = curvePath(
    twin.baseline.curve.map((p) => p.alertness),
    360,
    92,
    8,
  );
  const projPath = curvePath(
    twin.projected.curve.map((p) => p.alertness),
    360,
    92,
    8,
  );
  const shifted = morningShift !== 0 || eveningShift !== 0 || morningLux !== 8000;

  return (
    <Card>
      <CardHeader
        title="Circadian phase twin"
        subtitle="Forger-99 pacemaker model projected 5 days ahead from your solar light schedule."
        aside={
          shifted ? (
            <button
              type="button"
              onClick={() => {
                setMorningShift(0);
                setEveningShift(0);
                setMorningLux(8000);
              }}
              className="text-xs text-accent hover:underline"
            >
              Reset sliders
            </button>
          ) : (
            <Badge tone="neutral">Physics model</Badge>
          )
        }
      />

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-line bg-surface-2/40 px-3 py-2.5">
          <p className="text-[11px] uppercase tracking-wider text-text-3">Predicted DLMO</p>
          <p className="nums mt-1 text-lg font-semibold text-text-1">
            {clock(twin.projected.dlmoMinute)}
            {twin.dlmoDeltaMinutes !== 0 && (
              <span className="ml-2 text-xs font-normal text-accent">
                {formatSignedDuration(twin.dlmoDeltaMinutes)}
              </span>
            )}
          </p>
          <p className="mt-0.5 text-[11px] text-text-3">Dim-light melatonin onset window</p>
        </div>

        <div className="rounded-lg border border-line bg-surface-2/40 px-3 py-2.5">
          <p className="text-[11px] uppercase tracking-wider text-text-3">Core temp minimum</p>
          <p className="nums mt-1 text-lg font-semibold text-text-1">
            {clock(twin.projected.cbtMinMinute)}
            {twin.cbtMinDeltaMinutes !== 0 && (
              <span className="ml-2 text-xs font-normal text-accent">
                {formatSignedDuration(twin.cbtMinDeltaMinutes)}
              </span>
            )}
          </p>
          <p className="mt-0.5 text-[11px] text-text-3">Lowest alertness trough (~7h post-DLMO)</p>
        </div>
      </div>

      <div className="mt-4">
        <svg viewBox="0 0 360 92" className="w-full" role="img" aria-label="24-hour circadian phase waveform">
          <line x1="8" y1="84" x2="352" y2="84" stroke="var(--line)" strokeWidth="1" />
          <path d={basePath} fill="none" stroke="var(--text-3)" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="3 3" />
          <path d={projPath} fill="none" stroke="var(--accent)" strokeWidth="2" />
        </svg>
        <div className="nums flex justify-between px-1 text-[10px] text-text-3">
          <span>00:00</span>
          <span>06:00</span>
          <span>12:00</span>
          <span>18:00</span>
          <span>23:00</span>
        </div>
      </div>

      <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-3">
        <label className="block text-xs text-text-3">
          <span className="flex justify-between">
            <span>Morning light</span>
            <span className="nums text-text-2">{morningShift === 0 ? "baseline" : formatSignedDuration(morningShift)}</span>
          </span>
          <input
            type="range"
            min={-60}
            max={60}
            step={15}
            value={morningShift}
            onChange={(e) => setMorningShift(Number(e.target.value))}
            className="mt-1.5 w-full accent-accent"
          />
        </label>

        <label className="block text-xs text-text-3">
          <span className="flex justify-between">
            <span>Evening dim</span>
            <span className="nums text-text-2">{eveningShift === 0 ? "baseline" : formatSignedDuration(eveningShift)}</span>
          </span>
          <input
            type="range"
            min={-60}
            max={60}
            step={15}
            value={eveningShift}
            onChange={(e) => setEveningShift(Number(e.target.value))}
            className="mt-1.5 w-full accent-accent"
          />
        </label>

        <label className="block text-xs text-text-3">
          <span className="flex justify-between">
            <span>Outdoor intensity</span>
            <span className="nums text-text-2">{morningLux} lux</span>
          </span>
          <input
            type="range"
            min={500}
            max={20000}
            step={500}
            value={morningLux}
            onChange={(e) => setMorningLux(Number(e.target.value))}
            className="mt-1.5 w-full accent-accent"
          />
        </label>
      </div>
    </Card>
  );
}
