"use client";

/**
 * Stroop interference task — name the ink colour, not the word.
 */

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  metricsToRecord,
  scoreStroop,
  stroopPrimary,
  type StroopMetrics,
  type StroopTrial,
} from "@/lib/scoring";
import { saveGameResult } from "./shared";

const COLOURS = [
  { key: "r", label: "Red", word: "RED", css: "#ef4444" },
  { key: "g", label: "Green", word: "GREEN", css: "#22c55e" },
  { key: "b", label: "Blue", word: "BLUE", css: "#3b82f6" },
  { key: "y", label: "Yellow", word: "YELLOW", css: "#eab308" },
] as const;

const TOTAL_TRIALS = 32;

type Stim = { word: string; inkKey: string; inkCss: string; congruent: boolean };

function nextStim(): Stim {
  const wordItem = COLOURS[Math.floor(Math.random() * COLOURS.length)];
  const congruent = Math.random() < 0.5;
  const inkItem = congruent
    ? wordItem
    : COLOURS.filter((c) => c.key !== wordItem.key)[Math.floor(Math.random() * 3)];
  return { word: wordItem.word, inkKey: inkItem.key, inkCss: inkItem.css, congruent };
}

export function StroopGame({ date, currentMinute }: { date: string; currentMinute: number }) {
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "playing" | "done">("idle");
  const [isPractice, setIsPractice] = useState(false);
  const [stim, setStim] = useState<Stim>(() => nextStim());
  const [trialIdx, setTrialIdx] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [summary, setSummary] = useState<StroopMetrics | null>(null);
  const [saveState, setSaveState] = useState("");

  const trialsRef = useRef<StroopTrial[]>([]);
  const stimStartRef = useRef(0);
  const sessionStartRef = useRef(0);

  const finish = useCallback(async () => {
    const metrics = scoreStroop(trialsRef.current);
    setSummary(metrics);
    setPhase("done");
    const res = await saveGameResult({
      date,
      game: "stroop",
      atMinute: Math.round(currentMinute),
      durationSeconds: Math.max(1, Math.round((performance.now() - sessionStartRef.current) / 1000)),
      primaryMetric: stroopPrimary(metrics),
      metrics: metricsToRecord(metrics),
      isPractice,
    });
    setSaveState(res.ok ? "Saved" : res.error);
    if (res.ok) router.refresh();
  }, [currentMinute, date, isPractice, router]);

  const answer = useCallback(
    (key: string) => {
      if (phase !== "playing") return;
      const rt = Math.round(performance.now() - stimStartRef.current);
      const correct = key === stim.inkKey;
      trialsRef.current.push({ congruent: stim.congruent, correct, rt });
      setFeedback(correct ? `${rt} ms` : "Wrong colour");

      if (trialIdx + 1 >= TOTAL_TRIALS) {
        void finish();
        return;
      }
      setTrialIdx((i) => i + 1);
      setStim(nextStim());
      stimStartRef.current = performance.now();
    },
    [finish, phase, stim, trialIdx],
  );

  const start = () => {
    trialsRef.current = [];
    setSummary(null);
    setSaveState("");
    setFeedback("");
    setTrialIdx(0);
    setStim(nextStim());
    setPhase("playing");
    sessionStartRef.current = performance.now();
    stimStartRef.current = performance.now();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (phase === "playing" && ["r", "g", "b", "y"].includes(k)) {
        e.preventDefault();
        answer(k);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, answer]);

  return (
    <Card padded>
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs text-text-3">
          <span className="nums">
            {phase === "playing" ? `Trial ${trialIdx + 1}/${TOTAL_TRIALS}` : `${TOTAL_TRIALS} trials · R/G/B/Y`}
          </span>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={isPractice}
              disabled={phase === "playing"}
              onChange={(e) => setIsPractice(e.target.checked)}
              className="accent-accent"
            />
            Practice run
          </label>
        </div>

        <div className="flex h-44 flex-col items-center justify-center rounded-xl border border-line bg-surface-2/40">
          {phase === "idle" && (
            <Button onClick={start}>Start Stroop</Button>
          )}
          {phase === "playing" && (
            <span className="text-5xl font-extrabold tracking-wide" style={{ color: stim.inkCss }}>
              {stim.word}
            </span>
          )}
          {phase === "done" && summary && (
            <div className="text-center space-y-1">
              <p className="nums text-3xl font-bold text-accent">{summary.interferenceCost} ms</p>
              <p className="text-xs text-text-3">
                Interference cost · {summary.accuracy}% accuracy
              </p>
              <Button size="sm" variant="secondary" onClick={start} className="mt-2">
                Play again
              </Button>
            </div>
          )}
        </div>

        {phase === "playing" && (
          <div className="grid grid-cols-4 gap-2">
            {COLOURS.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => answer(c.key)}
                className="rounded-lg border border-line py-2.5 text-xs font-semibold hover:border-accent"
                style={{ color: c.css }}
              >
                {c.label} ({c.key.toUpperCase()})
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between text-xs text-text-3">
          <span aria-live="polite">{feedback}</span>
          {saveState && <Badge tone={saveState === "Saved" ? "ok" : "danger"}>{saveState}</Badge>}
        </div>
      </div>
    </Card>
  );
}
