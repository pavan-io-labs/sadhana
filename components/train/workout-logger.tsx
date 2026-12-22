/**
 * Workout logger — client component for logging sets during a training session.
 *
 * Matches workoutInputSchema strictly (weightKg, 0-based setIndex, sessionName,
 * track, weekInCycle, isDeload, fasted) and refreshes the server view on save.
 */

"use client";

import { useRouter } from "next/navigation";
import { useState, useCallback } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { ApiResponse } from "@/lib/api";

type SetEntry = {
  exerciseSlug: string;
  setIndex: number;
  reps: string;
  weightKg: string;
  holdSeconds: string;
  rpe: string;
  isWarmup: boolean;
  completed: boolean;
};

type ExercisePlan = {
  slug: string;
  name: string;
  target: string;
  sets: number;
  measure: "weight" | "reps" | "hold" | "time" | "rounds";
  prescription: string;
  suggestedWeight: number | null;
};

export function WorkoutLogger({
  date,
  track,
  sessionSlug,
  sessionName,
  weekInCycle,
  isDeload,
  exercises,
}: {
  date: string;
  track: "gentle" | "hardcore" | "custom";
  sessionSlug: string;
  sessionName: string;
  weekInCycle: number | null;
  isDeload: boolean;
  exercises: ExercisePlan[];
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [fasted, setFasted] = useState(false);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sets, setSets] = useState<SetEntry[]>(() => {
    const initial: SetEntry[] = [];
    exercises.forEach((ex) => {
      for (let i = 0; i < ex.sets; i++) {
        initial.push({
          exerciseSlug: ex.slug,
          setIndex: i, // zero-based to match workoutSetInputSchema
          reps: "",
          weightKg: ex.suggestedWeight !== null ? String(ex.suggestedWeight) : "",
          holdSeconds: "",
          rpe: "",
          isWarmup: false,
          completed: false,
        });
      }
    });
    return initial;
  });

  const [saved, setSaved] = useState(false);

  const updateSet = useCallback(
    (exerciseSlug: string, setIndex: number, field: keyof SetEntry, value: string | boolean) => {
      setSaved(false);
      setSets((prev) =>
        prev.map((s) =>
          s.exerciseSlug === exerciseSlug && s.setIndex === setIndex
            ? { ...s, [field]: value }
            : s,
        ),
      );
    },
    [],
  );

  const toggleComplete = useCallback((exerciseSlug: string, setIndex: number) => {
    setSaved(false);
    setSets((prev) =>
      prev.map((s) =>
        s.exerciseSlug === exerciseSlug && s.setIndex === setIndex
          ? { ...s, completed: !s.completed }
          : s,
      ),
    );
  }, []);

  const toNum = (value: string): number | null => {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  };

  const saveWorkout = useMutation({
    mutationFn: async () => {
      setError(null);
      const resp = await fetch("/api/workouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          track,
          sessionSlug,
          sessionName,
          fasted,
          weekInCycle,
          isDeload,
          notes,
          sets: sets.map((s) => ({
            exerciseSlug: s.exerciseSlug,
            setIndex: s.setIndex,
            reps: toNum(s.reps),
            weightKg: toNum(s.weightKg),
            holdSeconds: toNum(s.holdSeconds),
            rpe: toNum(s.rpe),
            isWarmup: s.isWarmup,
            completed: s.completed,
          })),
        }),
      });
      const payload = (await resp.json()) as ApiResponse<unknown>;
      if (!payload.ok) throw new Error(payload.error);
      return payload.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["workouts"] });
      setSaved(true);
      router.refresh();
    },
    onError: (err: Error) => setError(err.message),
  });

  const completedSets = sets.filter((s) => s.completed).length;
  const totalSets = sets.length;

  return (
    <Card padded={false}>
      <div className="border-b border-line px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-text-1">Log {sessionName}</h3>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-text-3 cursor-pointer">
              <input
                type="checkbox"
                checked={fasted}
                onChange={(e) => setFasted(e.target.checked)}
                className="accent-accent"
              />
              Fasted
            </label>
            <span className="nums text-xs text-text-3">{completedSets}/{totalSets} sets</span>
          </div>
        </div>
      </div>

      <div className="divide-y divide-line">
        {exercises.map((ex) => {
          const exSets = sets.filter((s) => s.exerciseSlug === ex.slug);
          return (
            <div key={ex.slug} className="px-4 py-3">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <p className="text-sm font-medium text-text-1">{ex.name}</p>
                  <p className="text-xs text-text-3">{ex.prescription}</p>
                </div>
                {ex.suggestedWeight !== null && (
                  <Badge tone="accent" className="text-[10px]">
                    {ex.suggestedWeight} kg
                  </Badge>
                )}
              </div>

              <div className="space-y-1.5">
                {exSets.map((set) => (
                  <div key={set.setIndex} className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleComplete(ex.slug, set.setIndex)}
                      aria-label={`Mark set ${set.setIndex + 1} complete`}
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs transition-colors ${
                        set.completed
                          ? "border-accent bg-accent text-accent-contrast"
                          : "border-line text-text-3 hover:border-accent/50"
                      }`}
                    >
                      {set.completed ? (
                        <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M2.2 6.3 4.8 8.9 9.8 3.2" />
                        </svg>
                      ) : (
                        set.setIndex + 1
                      )}
                    </button>

                    {ex.measure === "weight" && (
                      <>
                        <input
                          type="number"
                          step="0.5"
                          value={set.weightKg}
                          onChange={(e) =>
                            updateSet(ex.slug, set.setIndex, "weightKg", e.target.value)
                          }
                          placeholder="kg"
                          className="field nums w-16 text-center text-xs"
                        />
                        <span className="text-xs text-text-3">×</span>
                      </>
                    )}

                    {ex.measure === "hold" || ex.measure === "time" ? (
                      <input
                        type="number"
                        value={set.holdSeconds}
                        onChange={(e) =>
                          updateSet(ex.slug, set.setIndex, "holdSeconds", e.target.value)
                        }
                        placeholder="sec"
                        className="field nums w-16 text-center text-xs"
                      />
                    ) : (
                      <input
                        type="number"
                        value={set.reps}
                        onChange={(e) =>
                          updateSet(ex.slug, set.setIndex, "reps", e.target.value)
                        }
                        placeholder="reps"
                        className="field nums w-14 text-center text-xs"
                      />
                    )}

                    <input
                      type="number"
                      step="0.5"
                      value={set.rpe}
                      onChange={(e) =>
                        updateSet(ex.slug, set.setIndex, "rpe", e.target.value)
                      }
                      placeholder="RPE"
                      className="field nums w-14 text-center text-xs"
                      min={1}
                      max={10}
                    />
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      <div className="border-t border-line px-4 py-3 space-y-2">
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional session notes"
          className="field w-full text-xs"
        />
        {error ? <p className="text-xs text-danger">{error}</p> : null}
        {saved ? (
          <p className="text-sm text-ok text-center font-medium">Workout saved</p>
        ) : (
          <button
            type="button"
            onClick={() => saveWorkout.mutate()}
            disabled={saveWorkout.isPending || completedSets === 0}
            className="btn btn-accent w-full"
          >
            {saveWorkout.isPending ? "Saving…" : `Save workout (${completedSets} sets)`}
          </button>
        )}
      </div>
    </Card>
  );
}
