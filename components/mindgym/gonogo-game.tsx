"use client";

/**
 * Go / No-Go response inhibition task.
 */

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  goNogoPrimary,
  metricsToRecord,
  scoreGoNoGo,
  type GoNoGoMetrics,
} from "@/lib/scoring";
import { saveGameResult } from "./shared";

const TOTAL_TRIALS = 40;

export function GoNoGoGame({ date, currentMinute }: { date: string; currentMinute: number }) {
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "playing" | "done">("idle");
  const [isPractice, setIsPractice] = useState(false);
  const [current, setCurrent] = useState<"go" | "nogo" | "gap">("gap");
  const [index, setIndex] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [summary, setSummary] = useState<GoNoGoMetrics | null>(null);
  const [saveState, setSaveState] = useState("");

  const goTrialsRef = useRef<{ hit: boolean; rt: number }[]>([]);
  const noGoTrialsRef = useRef<{ inhibited: boolean }[]>([]);
  const respondedRef = useRef(false);
  const isGoRef = useRef(true);
  const stimStartRef = useRef(0);
  const sessionStartRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const idxRef = useRef(0);

  const clear = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  };

  const finish = useCallback(async () => {
    clear();
    const metrics = scoreGoNoGo(goTrialsRef.current, noGoTrialsRef.current);
    setSummary(metrics);
    setPhase("done");
    const res = await saveGameResult({
      date,
      game: "gonogo",
      atMinute: Math.round(currentMinute),
      durationSeconds: Math.max(1, Math.round((performance.now() - sessionStartRef.current) / 1000)),
      primaryMetric: goNogoPrimary(metrics),
      metrics: metricsToRecord(metrics),
      isPractice,
    });
    setSaveState(res.ok ? "Saved" : res.error);
    if (res.ok) router.refresh();
  }, [currentMinute, date, isPractice, router]);

  const runTrialRef = useRef<() => void>(() => {});

  const runTrial = useCallback(() => {
    if (idxRef.current >= TOTAL_TRIALS) {
      void finish();
      return;
    }
    const isGo = Math.random() < 0.78;
    isGoRef.current = isGo;
    respondedRef.current = false;
    setCurrent(isGo ? "go" : "nogo");
    setIndex(idxRef.current + 1);
    stimStartRef.current = performance.now();

    timerRef.current = setTimeout(() => {
      if (!respondedRef.current) {
        if (isGo) {
          goTrialsRef.current.push({ hit: false, rt: 0 });
          setFeedback("Missed Go");
        } else {
          noGoTrialsRef.current.push({ inhibited: true });
          setFeedback("Good inhibit");
        }
      }
      idxRef.current += 1;
      setCurrent("gap");
      timerRef.current = setTimeout(() => runTrialRef.current(), 450);
    }, 900);
  }, [finish]);

  useEffect(() => {
    runTrialRef.current = runTrial;
  }, [runTrial]);

  const tap = useCallback(() => {
    if (phase !== "playing" || current === "gap" || respondedRef.current) return;
    respondedRef.current = true;
    const rt = Math.round(performance.now() - stimStartRef.current);
    if (isGoRef.current) {
      goTrialsRef.current.push({ hit: true, rt });
      setFeedback(`${rt} ms`);
    } else {
      noGoTrialsRef.current.push({ inhibited: false });
      setFeedback("Commission error");
    }
  }, [phase, current]);

  const start = () => {
    clear();
    goTrialsRef.current = [];
    noGoTrialsRef.current = [];
    idxRef.current = 0;
    setSummary(null);
    setSaveState("");
    setFeedback("");
    setPhase("playing");
    sessionStartRef.current = performance.now();
    runTrial();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" && phase === "playing") {
        e.preventDefault();
        tap();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, tap]);

  useEffect(() => () => clear(), []);

  return (
    <Card padded>
      <div className="space-y-4">
        <div className="flex items-center justify-between text-xs text-text-3">
          <span className="nums">{phase === "playing" ? `Trial ${index}/${TOTAL_TRIALS}` : `${TOTAL_TRIALS} trials · Space / Tap on Green`}</span>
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

        <button
          type="button"
          onClick={phase === "playing" ? tap : start}
          className={`flex h-48 w-full flex-col items-center justify-center rounded-xl border-2 transition-colors ${
            phase === "playing" && current === "go"
              ? "border-ok bg-ok/20 text-ok"
              : phase === "playing" && current === "nogo"
                ? "border-danger bg-danger/20 text-danger"
                : "border-line bg-surface-2/40 text-text-1"
          }`}
        >
          {phase === "idle" && <span className="text-base font-semibold">Start Go / No-Go</span>}
          {phase === "playing" && current === "go" && <span className="text-4xl font-bold">GO</span>}
          {phase === "playing" && current === "nogo" && <span className="text-4xl font-bold">STOP</span>}
          {phase === "playing" && current === "gap" && <span className="text-sm text-text-3">+</span>}
          {phase === "done" && summary && (
            <div className="text-center space-y-1">
              <p className="nums text-3xl font-bold text-accent">{summary.commissionErrors} commissions</p>
              <p className="text-xs text-text-3">
                {summary.omissionErrors} omissions · {summary.meanGoRt} ms Go RT · {summary.accuracy}% acc
              </p>
              <span className="mt-2 inline-block text-xs text-text-2">Click to play again</span>
            </div>
          )}
        </button>

        <div className="flex items-center justify-between text-xs text-text-3">
          <span aria-live="polite">{feedback}</span>
          {saveState && <Badge tone={saveState === "Saved" ? "ok" : "danger"}>{saveState}</Badge>}
        </div>
      </div>
    </Card>
  );
}
