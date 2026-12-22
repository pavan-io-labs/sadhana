"use client";

/**
 * Corsi Block-Tapping task — adaptive visuospatial working memory.
 */

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { metricsToRecord, scoreSpan, spanPrimary, type SpanMetrics } from "@/lib/scoring";
import { saveGameResult } from "./shared";

// Fixed irregular 9-block layout (% coordinates inside relative square box).
const BLOCKS = [
  { id: 0, x: 14, y: 18 },
  { id: 1, x: 50, y: 10 },
  { id: 2, x: 82, y: 22 },
  { id: 3, x: 24, y: 46 },
  { id: 4, x: 60, y: 40 },
  { id: 5, x: 86, y: 58 },
  { id: 6, x: 12, y: 78 },
  { id: 7, x: 46, y: 76 },
  { id: 8, x: 74, y: 84 },
];

function randomSeq(len: number): number[] {
  const pool = BLOCKS.map((b) => b.id);
  const out: number[] = [];
  for (let i = 0; i < len && pool.length > 0; i++) {
    const idx = Math.floor(Math.random() * pool.length);
    out.push(pool.splice(idx, 1)[0]);
  }
  return out;
}

export function CorsiGame({ date, currentMinute }: { date: string; currentMinute: number }) {
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "showing" | "input" | "done">("idle");
  const [isPractice, setIsPractice] = useState(false);
  const [litBlock, setLitBlock] = useState<number | null>(null);
  const [seq, setSeq] = useState<number[]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const [length, setLength] = useState(3);
  const [feedback, setFeedback] = useState("");
  const [summary, setSummary] = useState<SpanMetrics | null>(null);
  const [saveState, setSaveState] = useState("");

  const resultsRef = useRef<{ length: number; correct: boolean }[]>([]);
  const missesRef = useRef(0);
  const startRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showSeq = useCallback((len: number) => {
    const next = randomSeq(len);
    setSeq(next);
    setPicked([]);
    setPhase("showing");
    let i = 0;
    const step = () => {
      if (i < next.length) {
        setLitBlock(next[i]);
        i += 1;
        timerRef.current = setTimeout(() => {
          setLitBlock(null);
          timerRef.current = setTimeout(step, 250);
        }, 650);
      } else {
        setPhase("input");
      }
    };
    step();
  }, []);

  const finish = useCallback(async () => {
    const metrics = scoreSpan("corsi", resultsRef.current);
    setSummary(metrics);
    setPhase("done");
    const res = await saveGameResult({
      date,
      game: "corsi",
      atMinute: Math.round(currentMinute),
      durationSeconds: Math.max(1, Math.round((performance.now() - startRef.current) / 1000)),
      primaryMetric: spanPrimary(metrics),
      metrics: metricsToRecord(metrics),
      isPractice,
    });
    setSaveState(res.ok ? "Saved" : res.error);
    if (res.ok) router.refresh();
  }, [currentMinute, date, isPractice, router]);

  const start = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    resultsRef.current = [];
    missesRef.current = 0;
    setLength(3);
    setSummary(null);
    setSaveState("");
    setFeedback("");
    startRef.current = performance.now();
    showSeq(3);
  };

  const handlePick = (id: number) => {
    if (phase !== "input") return;
    const nextPicked = [...picked, id];
    setPicked(nextPicked);
    setLitBlock(id);
    setTimeout(() => setLitBlock((cur) => (cur === id ? null : cur)), 180);

    const idx = nextPicked.length - 1;
    if (nextPicked[idx] !== seq[idx]) {
      resultsRef.current.push({ length, correct: false });
      missesRef.current += 1;
      if (missesRef.current >= 2) {
        setFeedback("Wrong block. Session complete.");
        void finish();
      } else {
        setFeedback(`Wrong block. One more try at ${length} blocks.`);
        timerRef.current = setTimeout(() => showSeq(length), 850);
      }
      return;
    }

    if (nextPicked.length === seq.length) {
      resultsRef.current.push({ length, correct: true });
      missesRef.current = 0;
      const nextLen = Math.min(9, length + 1);
      if (length === 9) {
        setFeedback("Perfect 9-block span!");
        void finish();
      } else {
        setFeedback(`Correct. Moving to ${nextLen} blocks.`);
        setLength(nextLen);
        timerRef.current = setTimeout(() => showSeq(nextLen), 700);
      }
    }
  };

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  return (
    <Card padded>
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs text-text-3">
          <span className="nums">{phase === "idle" ? "Adaptive 3–9 blocks" : `Span length ${length}`}</span>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={isPractice}
              disabled={phase === "showing" || phase === "input"}
              onChange={(e) => setIsPractice(e.target.checked)}
              className="accent-accent"
            />
            Practice run
          </label>
        </div>

        <div className="relative mx-auto aspect-square w-full max-w-xs rounded-xl border border-line bg-surface-2/40">
          {BLOCKS.map((b) => {
            const lit = litBlock === b.id;
            return (
              <button
                key={b.id}
                type="button"
                disabled={phase !== "input"}
                aria-label={`Block ${b.id + 1}`}
                onClick={() => handlePick(b.id)}
                style={{ left: `${b.x}%`, top: `${b.y}%` }}
                className={`absolute h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-md border transition-all ${
                  lit
                    ? "border-accent bg-accent scale-110"
                    : "border-line bg-surface-2 hover:border-accent/50"
                }`}
              />
            );
          })}
          {phase === "idle" && (
            <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-bg/70">
              <Button onClick={start}>Start Corsi</Button>
            </div>
          )}
          {phase === "done" && summary && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-bg/85 text-center">
              <p className="nums text-4xl font-bold text-accent">{summary.maxSpan}</p>
              <p className="text-xs text-text-3">Max spatial span</p>
              <Button size="sm" variant="secondary" onClick={start}>
                Play again
              </Button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between text-xs text-text-3">
          <span aria-live="polite">{feedback || (phase === "input" ? "Tap blocks in the same order" : "Ready")}</span>
          {saveState && <Badge tone={saveState === "Saved" ? "ok" : "danger"}>{saveState}</Badge>}
        </div>
      </div>
    </Card>
  );
}
