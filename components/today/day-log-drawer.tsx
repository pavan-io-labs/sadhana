"use client";

/**
 * Compact Morning & Evening Check-In panel on Today.
 *
 * Writes directly to POST /api/logs so resting HR drift, social jetlag, sleep vs PVT,
 * and the composed Briefing all receive real logged data with zero navigation friction.
 */

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import type { ApiResponse } from "@/lib/api";
import { formatDuration, sleepDurationMinutes, wrapMinute } from "@/lib/time";

type InitialLog = {
  wakeMinute: number | null;
  sleepMinute: number | null;
  sleepQuality: number | null;
  restingHr: number | null;
  mood: number | null;
  energy: number | null;
  morningLight: boolean | null;
  hardTaskBeforeNoon: boolean | null;
  notes: string;
  tomorrowIntention: string;
} | null;

function minuteToInput(m: number | null): string {
  if (m === null) return "";
  const total = wrapMinute(Math.round(m));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function inputToSleepMinute(val: string): number | null {
  if (!val) return null;
  const [h, m] = val.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  const mins = h * 60 + m;
  // Hours 00:00–09:59 represent post-midnight lights-out (> 1440) on the day log line.
  return mins < 600 ? mins + 1440 : mins;
}

function inputToWakeMinute(val: string): number | null {
  if (!val) return null;
  const [h, m] = val.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

export function DayLogDrawer({
  date,
  initial,
  defaultWakeMinute,
  defaultBedtimeMinute,
}: {
  date: string;
  initial: InitialLog;
  defaultWakeMinute: number;
  defaultBedtimeMinute: number;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sleepTime, setSleepTime] = useState(
    minuteToInput(initial?.sleepMinute ?? defaultBedtimeMinute),
  );
  const [wakeTime, setWakeTime] = useState(
    minuteToInput(initial?.wakeMinute ?? defaultWakeMinute),
  );
  const [sleepQuality, setSleepQuality] = useState<number | null>(initial?.sleepQuality ?? null);
  const [restingHr, setRestingHr] = useState(
    initial?.restingHr !== null && initial?.restingHr !== undefined ? String(initial.restingHr) : "",
  );
  const [mood, setMood] = useState<number | null>(initial?.mood ?? null);
  const [energy, setEnergy] = useState<number | null>(initial?.energy ?? null);
  const [morningLight, setMorningLight] = useState<boolean>(initial?.morningLight ?? false);
  const [hardTaskBeforeNoon, setHardTaskBeforeNoon] = useState<boolean>(
    initial?.hardTaskBeforeNoon ?? false,
  );
  const [tomorrowIntention, setTomorrowIntention] = useState(initial?.tomorrowIntention ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<{ kind: "idle" | "saved" | "error"; message?: string }>({
    kind: "idle",
  });

  const parsedSleep = inputToSleepMinute(sleepTime);
  const parsedWake = inputToWakeMinute(wakeTime);
  const previewDuration =
    parsedSleep !== null && parsedWake !== null
      ? sleepDurationMinutes(parsedSleep, parsedWake)
      : null;

  const hasLogged =
    initial !== null &&
    (initial.wakeMinute !== null ||
      initial.sleepMinute !== null ||
      initial.restingHr !== null ||
      initial.sleepQuality !== null);

  const save = async () => {
    setSaving(true);
    setStatus({ kind: "idle" });
    try {
      const hr = restingHr.trim() ? Number(restingHr) : null;
      const resp = await fetch("/api/logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          sleepMinute: parsedSleep,
          wakeMinute: parsedWake,
          sleepQuality,
          restingHr: Number.isFinite(hr) ? hr : null,
          mood,
          energy,
          morningLight,
          hardTaskBeforeNoon,
          tomorrowIntention,
          notes,
        }),
      });
      const payload = (await resp.json()) as ApiResponse<unknown>;
      if (!payload.ok) {
        setStatus({ kind: "error", message: payload.error });
        return;
      }
      setStatus({ kind: "saved", message: "Check-in saved." });
      router.refresh();
    } catch {
      setStatus({ kind: "error", message: "Could not reach server to save check-in." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader
        title="Daily check-in"
        subtitle={
          hasLogged
            ? [
                previewDuration !== null ? formatDuration(previewDuration) + " sleep" : null,
                initial?.restingHr ? `${initial.restingHr} bpm` : null,
                initial?.sleepQuality ? `quality ${initial.sleepQuality}/5` : null,
              ]
                .filter(Boolean)
                .join(" · ") || "Logged for today"
            : "Log sleep, resting HR, and focus in 10 seconds to wake up rules & Insights."
        }
        aside={
          <div className="flex items-center gap-2">
            {hasLogged ? <Badge tone="ok">Logged</Badge> : <Badge tone="neutral">Optional</Badge>}
            <Button size="sm" variant="secondary" onClick={() => setOpen((v) => !v)}>
              {open ? "Close" : hasLogged ? "Edit" : "Check in"}
            </Button>
          </div>
        }
      />

      {open ? (
        <div className="space-y-4 border-t border-line pt-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-xs text-text-3">
              Lights out
              <input
                type="time"
                value={sleepTime}
                onChange={(e) => setSleepTime(e.target.value)}
                className="field nums mt-1 w-full"
              />
            </label>
            <label className="block text-xs text-text-3">
              Woke up
              <input
                type="time"
                value={wakeTime}
                onChange={(e) => setWakeTime(e.target.value)}
                className="field nums mt-1 w-full"
              />
            </label>
            <label className="block text-xs text-text-3">
              Resting HR (bpm)
              <input
                type="number"
                min={25}
                max={220}
                placeholder="e.g. 56"
                value={restingHr}
                onChange={(e) => setRestingHr(e.target.value)}
                className="field nums mt-1 w-full"
              />
            </label>
          </div>

          {previewDuration !== null ? (
            <p className="nums text-xs text-text-3">
              Calculated sleep: <span className="font-medium text-text-1">{formatDuration(previewDuration)}</span>
            </p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <span className="block text-xs text-text-3 mb-1.5">Sleep quality</span>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSleepQuality(sleepQuality === n ? null : n)}
                    className={`h-8 w-8 rounded-md border text-xs nums transition-colors ${
                      sleepQuality === n
                        ? "border-accent bg-accent/15 text-accent font-semibold"
                        : "border-line text-text-3 hover:border-accent/40"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="block text-xs text-text-3 mb-1.5">Energy</span>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setEnergy(energy === n ? null : n)}
                    className={`h-8 w-8 rounded-md border text-xs nums transition-colors ${
                      energy === n
                        ? "border-accent bg-accent/15 text-accent font-semibold"
                        : "border-line text-text-3 hover:border-accent/40"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="block text-xs text-text-3 mb-1.5">Mood</span>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setMood(mood === n ? null : n)}
                    className={`h-8 w-8 rounded-md border text-xs nums transition-colors ${
                      mood === n
                        ? "border-accent bg-accent/15 text-accent font-semibold"
                        : "border-line text-text-3 hover:border-accent/40"
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-sm text-text-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={morningLight}
                onChange={(e) => setMorningLight(e.target.checked)}
                className="accent-accent"
              />
              Got outdoor morning light
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={hardTaskBeforeNoon}
                onChange={(e) => setHardTaskBeforeNoon(e.target.checked)}
                className="accent-accent"
              />
              Hard task done before solar noon
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-xs text-text-3">
              Tomorrow&apos;s one hard task
              <input
                type="text"
                maxLength={400}
                placeholder="Evening intention..."
                value={tomorrowIntention}
                onChange={(e) => setTomorrowIntention(e.target.value)}
                className="field mt-1 w-full"
              />
            </label>
            <label className="block text-xs text-text-3">
              Notes
              <input
                type="text"
                maxLength={2000}
                placeholder="Anything unusual (travel, stress, late meal)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="field mt-1 w-full"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-3">
            <p
              aria-live="polite"
              className={`text-xs ${status.kind === "error" ? "text-danger" : "text-ok"}`}
            >
              {status.message ?? ""}
            </p>
            <Button onClick={() => void save()} disabled={saving}>
              {saving ? "Saving…" : "Save check-in"}
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
