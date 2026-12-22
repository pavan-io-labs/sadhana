/**
 * Meal, caffeine, and hydration loggers for the Nourish page.
 *
 * Includes editable time inputs, inline error handling, and router.refresh() so
 * server-rendered gauges and Today's advisories update immediately after logging.
 */

"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import type { ApiResponse } from "@/lib/api";
import { wrapMinute } from "@/lib/time";

type MealKind = "breakfast" | "lunch" | "dinner" | "snack";
type CaffeineSource = "coffee" | "tea" | "matcha" | "energy-drink" | "other";

function minuteToTime(m: number): string {
  const total = wrapMinute(Math.round(m));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function timeToMinute(val: string, fallback: number): number {
  const [h, m] = val.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return Math.round(fallback);
  return h * 60 + m;
}

export function MealLogger({ date, currentMinute }: { date: string; currentMinute: number }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<MealKind>("lunch");
  const [time, setTime] = useState(() => minuteToTime(currentMinute));
  const [size, setSize] = useState(3);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  const logMeal = useMutation({
    mutationFn: async () => {
      setError(null);
      const resp = await fetch("/api/nourish/meal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          kind,
          atMinute: timeToMinute(time, currentMinute),
          size,
          notes,
        }),
      });
      const payload = (await resp.json()) as ApiResponse<unknown>;
      if (!payload.ok) throw new Error(payload.error);
      return payload.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["nourish"] });
      setNotes("");
      router.refresh();
    },
    onError: (err: Error) => setError(err.message),
  });

  return (
    <Card padded>
      <h3 className="text-sm font-semibold text-text-1 mb-3">Log a meal</h3>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {(["breakfast", "lunch", "dinner", "snack"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={`rounded-full border px-3 py-1 text-xs capitalize transition-colors ${
                kind === k
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-line text-text-3 hover:border-accent/30"
              }`}
            >
              {k}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <label className="text-xs text-text-3 block mb-1">Size: {size}/5</label>
            <div className="flex gap-1.5">
              {Array.from({ length: 5 }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Meal size ${i + 1} of 5`}
                  onClick={() => setSize(i + 1)}
                  className={`h-4 w-4 rounded-full transition-colors ${
                    i < size ? "bg-accent" : "bg-surface-2"
                  }`}
                />
              ))}
            </div>
          </div>
          <label className="text-xs text-text-3">
            Time
            <input
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="field nums mt-1 block"
            />
          </label>
        </div>

        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional notes"
          className="field w-full"
        />

        {error ? <p className="text-xs text-danger">{error}</p> : null}

        <button
          type="button"
          onClick={() => logMeal.mutate()}
          disabled={logMeal.isPending}
          className="btn btn-accent w-full"
        >
          {logMeal.isPending ? "Logging…" : "Log meal"}
        </button>
      </div>
    </Card>
  );
}

export function CaffeineLogger({ date, currentMinute }: { date: string; currentMinute: number }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [source, setSource] = useState<CaffeineSource>("coffee");
  const [time, setTime] = useState(() => minuteToTime(currentMinute));
  const [mg, setMg] = useState(80);
  const [error, setError] = useState<string | null>(null);

  const DOSES: Record<CaffeineSource, number> = {
    coffee: 80,
    tea: 30,
    matcha: 50,
    "energy-drink": 160,
    other: 80,
  };

  const logCaffeine = useMutation({
    mutationFn: async () => {
      setError(null);
      const resp = await fetch("/api/nourish/caffeine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          atMinute: timeToMinute(time, currentMinute),
          milligrams: mg,
          source,
        }),
      });
      const payload = (await resp.json()) as ApiResponse<unknown>;
      if (!payload.ok) throw new Error(payload.error);
      return payload.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["nourish"] });
      router.refresh();
    },
    onError: (err: Error) => setError(err.message),
  });

  return (
    <Card padded>
      <h3 className="text-sm font-semibold text-text-1 mb-3">Log caffeine</h3>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(DOSES) as CaffeineSource[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setSource(s);
                setMg(DOSES[s]);
              }}
              className={`rounded-full border px-3 py-1 text-xs capitalize transition-colors ${
                source === s
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-line text-text-3 hover:border-accent/30"
              }`}
            >
              {s.replace("-", " ")}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              type="number"
              value={mg}
              onChange={(e) => setMg(Number(e.target.value))}
              className="field w-20 nums"
              min={0}
              max={600}
            />
            <span className="text-xs text-text-3">mg</span>
          </div>
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="field nums"
          />
        </div>

        {error ? <p className="text-xs text-danger">{error}</p> : null}

        <button
          type="button"
          onClick={() => logCaffeine.mutate()}
          disabled={logCaffeine.isPending}
          className="btn btn-accent w-full"
        >
          {logCaffeine.isPending ? "Logging…" : "Log caffeine"}
        </button>
      </div>
    </Card>
  );
}

export function HydrationLogger({ date }: { date: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const addWater = useMutation({
    mutationFn: async (ml: number) => {
      setError(null);
      const resp = await fetch("/api/nourish/hydration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ date, addMilliliters: ml }),
      });
      const payload = (await resp.json()) as ApiResponse<unknown>;
      if (!payload.ok) throw new Error(payload.error);
      return payload.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["nourish"] });
      router.refresh();
    },
    onError: (err: Error) => setError(err.message),
  });

  return (
    <Card padded>
      <h3 className="text-sm font-semibold text-text-1 mb-3">Water</h3>
      <div className="flex gap-2">
        {[250, 500, 750].map((ml) => (
          <button
            key={ml}
            type="button"
            onClick={() => addWater.mutate(ml)}
            disabled={addWater.isPending}
            className="btn flex-1 text-sm"
          >
            +{ml} ml
          </button>
        ))}
      </div>
      {error ? <p className="mt-2 text-xs text-danger">{error}</p> : null}
    </Card>
  );
}
