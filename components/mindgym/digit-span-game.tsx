"use client";

/**
 * Digit Span task (forward & backward adaptive verbal working memory).
 */

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { metricsToRecord, scoreSpan, spanPrimary, type SpanMetrics } from "@/lib/scoring";
import { saveGameResult } from "./shared";

function randomDigits(len: number): string {
  let out = "";
  for (let i = 0; i < len; i++) out += String(Math.floor(Math.random() * 10));
  return out;
}

export function DigitSpanGame({ date, currentMinute }: { date: string; currentMinute: number }) {
  const router = useRouter();
  const [mode, setMode] = useState<"forward" | "backward">("forward");
  const [isPractice, setIsPractice] = useState(false);
  const [phase, setPhase] = useState<"idle" | "showing" | "input" | "done">("idle");
  const [seq, setSeq] = useState("");
  const [displayDigit, setDisplayDigit] = useState("");
  const [inputVal, setInputVal] = useState("");
  const [length, setLength] = useState(3);
  const [feedback, setFeedback] = useState("");
  const [summary, setSummary] = useState<SpanMetrics | null>(null);
  const [saveState, setSaveState] = useState("");

  const resultsRef = useRef<{ length: number; correct: boolean }[]>([]);
  const missesAtLenRef = useRef(0);
  const startRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showSequence = useCallback((len: number) => {
    const next = randomDigits(len);
    setSeq(next);
    setInputVal("");
    setPhase("showing");
    let i = 0;
    const step = () => {
      if (i < next.length) {
        setDisplayDigit(next[i]);
        i += 1;
        timerRef.current = setTimeout(() => {
          setDisplayDigit("");
          timerRef.current = setTimeout(step, 200);
        }, 700);
      } else {
        setPhase("input");
      }
    };
    step();
  }, []);

  const finish = useCallback(async () => {
    const metrics = scoreSpan(mode, resultsRef.current);
    setSummary(metrics);
    setPhase("done");
    const res = await saveGameResult({
      date,
      game: "digit-span",
      atMinute: Math.round(currentMinute),
      durationSeconds: Math.max(1, Math.round((performance.now() - startRef.current) / 1000)),
      primaryMetric: spanPrimary(metrics),
      metrics: metricsToRecord(metrics),
      isPractice,
      notes: mode,
    });
    setSaveState(res.ok ? "Saved" : res.error);
    if (res.ok) router.refresh();
  }, [currentMinute, date, isPractice, mode, router]);

  const start = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    resultsRef.current = [];
    missesAtLenRef.current = 0;
    setLength(3);
    setSummary(null);
    setSaveState("");
    setFeedback("");
    startRef.current = performance.now();
    showSequence(3);
  };

  const submit = () => {
    const expected = mode === "forward" ? seq : seq.split("").reverse().join("");
    const correct = inputVal.trim() === expected;
    resultsRef.current.push({ length, correct });

    if (correct) {
      setFeedback(`Correct. Moving to ${length + 1} digits.`);
      missesAtLenRef.current = 0;
      const nextLen = length + 1;
      setLength(nextLen);
      timerRef.current = setTimeout(() => showSequence(nextLen), 600);
    } else {
      missesAtLenRef.current += 1;
      if (missesAtLenRef.current >= 2) {
        setFeedback(`Expected ${expected}. Session complete.`);
        void finish();
      } else {
        setFeedback(`Expected ${expected}. One more try at ${length} digits.`);
        timerRef.current = setTimeout(() => showSequence(length), 900);
      }
    }
  };

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  return (
    <Card padded>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-3">
          <div className="flex gap-2">
            {(["forward", "backward"] as const).map((m) => (
              <button
                key={m}
                type="button"
                disabled={phase === "showing" || phase === "input"}
                onClick={() => setMode(m)}
                className={`rounded-full border px-3 py-1 capitalize ${
                  mode === m ? "border-accent bg-accent/15 text-accent" : "border-line text-text-3"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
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

        <div className="flex h-44 flex-col items-center justify-center rounded-xl border border-line bg-surface-2/40">
          {phase === "idle" && <Button onClick={start}>Start Digit Span ({mode})</Button>}
          {phase === "showing" && (
            <span className="nums text-6xl font-bold text-text-1">{displayDigit}</span>
          )}
          {phase === "input" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
              className="flex items-center gap-2"
            >
              <input
                autoFocus
                inputMode="numeric"
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                placeholder={mode === "forward" ? "Type in order" : "Type reversed"}
                className="field nums w-40 text-center text-lg"
              />
              <Button type="submit">Check</Button>
            </form>
          )}
          {phase === "done" && summary && (
            <div className="text-center space-y-1">
              <p className="nums text-4xl font-bold text-accent">{summary.maxSpan}</p>
              <p className="text-xs text-text-3">Max {mode} span · {summary.trialsCorrect}/{summary.trialsAttempted} right</p>
              <Button size="sm" variant="secondary" onClick={start} className="mt-2">
                Play again
              </Button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between text-xs text-text-3">
          <span aria-live="polite">{feedback}</span>
          {saveState && <Badge tone={saveState === "Saved" ? "ok" : "danger"}>{saveState}</Badge>}
        </div>
      </div>
    </Card>
  );
}
