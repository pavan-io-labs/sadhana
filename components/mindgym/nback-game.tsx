"use client";

/**
 * Dual N-Back working memory task (position + spoken/displayed letter).
 * Uses Web Speech API when available with visual letter fallback.
 */

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  metricsToRecord,
  nbackPrimary,
  scoreNback,
  type NbackMetrics,
} from "@/lib/scoring";
import { saveGameResult } from "./shared";

const LETTERS = ["C", "H", "K", "L", "Q", "R", "S", "T"] as const;
const TOTAL_STEPS = 20;

type Step = { pos: number; letter: string };

function speakLetter(letter: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(letter);
    utter.rate = 1.1;
    window.speechSynthesis.speak(utter);
  } catch {
    // Visual letter is always rendered as fallback.
  }
}

export function NbackGame({ date, currentMinute }: { date: string; currentMinute: number }) {
  const router = useRouter();
  const [n, setN] = useState(2);
  const [isPractice, setIsPractice] = useState(false);
  const [phase, setPhase] = useState<"idle" | "playing" | "done">("idle");
  const [stepIdx, setStepIdx] = useState(-1);
  const [current, setCurrent] = useState<Step | null>(null);
  const [posPressed, setPosPressed] = useState(false);
  const [audPressed, setAudPressed] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [summary, setSummary] = useState<NbackMetrics | null>(null);
  const [saveState, setSaveState] = useState("");

  const historyRef = useRef<Step[]>([]);
  const talliesRef = useRef({ hits: 0, misses: 0, falseAlarms: 0, correctRejections: 0 });
  const posFlagRef = useRef(false);
  const audFlagRef = useRef(false);
  const startRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scorePrevious = useCallback(
    (idx: number) => {
      if (idx < n) return;
      const cur = historyRef.current[idx];
      const prev = historyRef.current[idx - n];
      const posMatch = cur.pos === prev.pos;
      const audMatch = cur.letter === prev.letter;

      for (const [match, pressed] of [
        [posMatch, posFlagRef.current],
        [audMatch, audFlagRef.current],
      ] as const) {
        if (match && pressed) talliesRef.current.hits += 1;
        else if (match && !pressed) talliesRef.current.misses += 1;
        else if (!match && pressed) talliesRef.current.falseAlarms += 1;
        else talliesRef.current.correctRejections += 1;
      }
    },
    [n],
  );

  const finish = useCallback(async () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const { hits, misses, falseAlarms, correctRejections } = talliesRef.current;
    const metrics = scoreNback(hits, misses, falseAlarms, correctRejections, n);
    setSummary(metrics);
    setCurrent(null);
    setPhase("done");
    const res = await saveGameResult({
      date,
      game: "nback",
      atMinute: Math.round(currentMinute),
      durationSeconds: Math.max(1, Math.round((performance.now() - startRef.current) / 1000)),
      primaryMetric: nbackPrimary(metrics),
      metrics: metricsToRecord(metrics),
      isPractice,
    });
    setSaveState(res.ok ? "Saved" : res.error);
    if (res.ok) router.refresh();
  }, [currentMinute, date, isPractice, n, router]);

  const advanceRef = useRef<(idx: number) => void>(() => {});

  const advance = useCallback(
    (nextIdx: number) => {
      if (nextIdx > 0) scorePrevious(nextIdx - 1);
      if (nextIdx >= TOTAL_STEPS + n) {
        void finish();
        return;
      }

      const prevN = nextIdx >= n ? historyRef.current[nextIdx - n] : null;
      const pos = prevN && Math.random() < 0.3 ? prevN.pos : Math.floor(Math.random() * 9);
      const letter =
        prevN && Math.random() < 0.3
          ? prevN.letter
          : LETTERS[Math.floor(Math.random() * LETTERS.length)];
      const step = { pos, letter };
      historyRef.current.push(step);
      posFlagRef.current = false;
      audFlagRef.current = false;
      setPosPressed(false);
      setAudPressed(false);
      setStepIdx(nextIdx);
      setCurrent(step);
      speakLetter(letter);

      timerRef.current = setTimeout(() => {
        setCurrent(null);
        timerRef.current = setTimeout(() => advanceRef.current(nextIdx + 1), 900);
      }, 1500);
    },
    [finish, n, scorePrevious],
  );

  useEffect(() => {
    advanceRef.current = advance;
  }, [advance]);

  const pressPos = useCallback(() => {
    if (phase !== "playing" || stepIdx < n) return;
    posFlagRef.current = true;
    setPosPressed(true);
    setFeedback("Position match marked (A)");
  }, [n, phase, stepIdx]);

  const pressAud = useCallback(() => {
    if (phase !== "playing" || stepIdx < n) return;
    audFlagRef.current = true;
    setAudPressed(true);
    setFeedback("Letter match marked (L)");
  }, [n, phase, stepIdx]);

  const start = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    historyRef.current = [];
    talliesRef.current = { hits: 0, misses: 0, falseAlarms: 0, correctRejections: 0 };
    setSummary(null);
    setSaveState("");
    setFeedback(`Track ${n} steps back. A = position, L = letter.`);
    startRef.current = performance.now();
    setPhase("playing");
    advance(0);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (phase === "playing" && k === "a") pressPos();
      if (phase === "playing" && k === "l") pressAud();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, pressAud, pressPos]);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  return (
    <Card padded>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-3">
          <div className="flex items-center gap-2">
            {[1, 2, 3].map((level) => (
              <button
                key={level}
                type="button"
                disabled={phase === "playing"}
                onClick={() => setN(level)}
                className={`rounded-full border px-3 py-1 ${
                  n === level ? "border-accent bg-accent/15 text-accent" : "border-line text-text-3"
                }`}
              >
                {level}-Back
              </button>
            ))}
          </div>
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

        <div className="mx-auto grid max-w-[240px] grid-cols-3 gap-2">
          {Array.from({ length: 9 }, (_, i) => {
            const active = phase === "playing" && current?.pos === i;
            return (
              <div
                key={i}
                className={`flex aspect-square items-center justify-center rounded-lg border text-lg font-bold transition-colors ${
                  active
                    ? "border-accent bg-accent text-accent-contrast"
                    : "border-line bg-surface-2/50 text-text-3"
                }`}
              >
                {active ? current.letter : ""}
              </div>
            );
          })}
        </div>

        {phase === "idle" && (
          <div className="text-center">
            <Button onClick={start}>Start Dual {n}-Back</Button>
          </div>
        )}

        {phase === "playing" && (
          <div className="flex justify-center gap-3">
            <Button
              variant={posPressed ? "primary" : "secondary"}
              onClick={pressPos}
              disabled={stepIdx < n}
            >
              Position (A)
            </Button>
            <Button
              variant={audPressed ? "primary" : "secondary"}
              onClick={pressAud}
              disabled={stepIdx < n}
            >
              Letter (L)
            </Button>
          </div>
        )}

        {phase === "done" && summary && (
          <div className="rounded-lg border border-line bg-surface-2/40 p-4 text-center space-y-1">
            <p className="nums text-3xl font-bold text-accent">d′ = {summary.dPrime}</p>
            <p className="text-xs text-text-3">
              {n}-Back · {summary.accuracy}% accuracy · {summary.hits} hits · {summary.falseAlarms} false alarms
            </p>
            <Button size="sm" variant="secondary" onClick={start} className="mt-2">
              Play again
            </Button>
          </div>
        )}

        <div className="flex items-center justify-between text-xs text-text-3">
          <span aria-live="polite">
            {phase === "playing" ? `Step ${stepIdx + 1}/${TOTAL_STEPS + n}` : feedback || "Ready"}
          </span>
          {saveState && <Badge tone={saveState === "Saved" ? "ok" : "danger"}>{saveState}</Badge>}
        </div>
      </div>
    </Card>
  );
}
