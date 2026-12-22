"use client";

/**
 * Psychomotor Vigilance Task (PVT-B / quick check).
 * High-resolution timing via performance.now() + requestAnimationFrame.
 */

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { metricsToRecord, pvtPrimary, scorePvt, type PvtMetrics, type PvtTrial } from "@/lib/scoring";
import { saveGameResult } from "./shared";

type Phase = "idle" | "waiting" | "stimulus" | "feedback" | "done";

export function PvtGame({ date, currentMinute }: { date: string; currentMinute: number }) {
  const router = useRouter();
  const [durationSec, setDurationSec] = useState<60 | 180>(180);
  const [isPractice, setIsPractice] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [liveMs, setLiveMs] = useState(0);
  const [lastMsg, setLastMsg] = useState("");
  const [remainingSec, setRemainingSec] = useState<number>(durationSec);
  const [summary, setSummary] = useState<PvtMetrics | null>(null);
  const [saveState, setSaveState] = useState<string>("");

  const startMsRef = useRef(0);
  const stimStartRef = useRef(0);
  const trialsRef = useRef<PvtTrial[]>([]);
  const falseStartsRef = useRef(0);
  const waitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rafRef = useRef<number | null>(null);
  const durationRef = useRef(durationSec);
  const isPracticeRef = useRef(isPractice);

  useEffect(() => {
    durationRef.current = durationSec;
  }, [durationSec]);

  useEffect(() => {
    isPracticeRef.current = isPractice;
  }, [isPractice]);

  const clearTimers = useCallback(() => {
    if (waitTimerRef.current) clearTimeout(waitTimerRef.current);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    if (tickTimerRef.current) clearInterval(tickTimerRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    waitTimerRef.current = null;
    feedbackTimerRef.current = null;
    tickTimerRef.current = null;
    rafRef.current = null;
  }, []);

  const finishSession = useCallback(async () => {
    clearTimers();
    const metrics = scorePvt(trialsRef.current, falseStartsRef.current);
    setSummary(metrics);
    setPhase("done");
    setLastMsg(`Done. Median RT ${metrics.medianRt} ms, ${metrics.lapses} lapses.`);

    if (metrics.trialCount > 0) {
      const res = await saveGameResult({
        date,
        game: "pvt",
        atMinute: Math.round(currentMinute),
        durationSeconds: Math.max(1, Math.round((performance.now() - startMsRef.current) / 1000)),
        primaryMetric: pvtPrimary(metrics),
        metrics: metricsToRecord(metrics),
        isPractice: isPracticeRef.current,
      });
      setSaveState(res.ok ? "Saved" : res.error);
      if (res.ok) router.refresh();
    }
  }, [clearTimers, currentMinute, date, router]);

  const scheduleRef = useRef<() => void>(() => {});

  const scheduleStimulus = useCallback(() => {
    const elapsedSec = (performance.now() - startMsRef.current) / 1000;
    if (elapsedSec >= durationRef.current) {
      void finishSession();
      return;
    }
    setPhase("waiting");
    setLiveMs(0);
    // Random ISI: 2–6s for 1-min quick check, 2–10s for standard 3-min PVT-B.
    const maxDelay = durationRef.current === 60 ? 6000 : 10000;
    const delay = 2000 + Math.random() * (maxDelay - 2000);
    waitTimerRef.current = setTimeout(() => {
      stimStartRef.current = performance.now();
      setPhase("stimulus");
      const loop = () => {
        const ms = Math.round(performance.now() - stimStartRef.current);
        setLiveMs(ms);
        if (ms >= 3000) {
          trialsRef.current.push({ rt: 3000, lapse: true });
          setLastMsg("Lapse (timeout)");
          setPhase("feedback");
          feedbackTimerRef.current = setTimeout(() => scheduleRef.current(), 600);
          return;
        }
        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    }, delay);
  }, [finishSession]);

  useEffect(() => {
    scheduleRef.current = scheduleStimulus;
  }, [scheduleStimulus]);

  const handleTap = useCallback(() => {
    if (phase === "waiting") {
      if (waitTimerRef.current) clearTimeout(waitTimerRef.current);
      falseStartsRef.current += 1;
      setLastMsg("Too early! False start recorded.");
      setPhase("feedback");
      feedbackTimerRef.current = setTimeout(scheduleStimulus, 700);
      return;
    }
    if (phase === "stimulus") {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      const rt = Math.round(performance.now() - stimStartRef.current);
      const lapse = rt > 500;
      trialsRef.current.push({ rt, lapse });
      setLiveMs(rt);
      setLastMsg(lapse ? `${rt} ms (lapse)` : `${rt} ms`);
      setPhase("feedback");
      feedbackTimerRef.current = setTimeout(scheduleStimulus, 600);
    }
  }, [phase, scheduleStimulus]);

  const start = useCallback(() => {
    clearTimers();
    trialsRef.current = [];
    falseStartsRef.current = 0;
    setSummary(null);
    setSaveState("");
    setLastMsg("Wait for the counter, then tap or press Space.");
    setRemainingSec(durationSec);
    startMsRef.current = performance.now();

    tickTimerRef.current = setInterval(() => {
      const left = Math.max(0, Math.ceil(durationRef.current - (performance.now() - startMsRef.current) / 1000));
      setRemainingSec(left);
    }, 250);

    scheduleStimulus();
  }, [clearTimers, durationSec, scheduleStimulus]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" && (phase === "waiting" || phase === "stimulus")) {
        e.preventDefault();
        handleTap();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, handleTap]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  return (
    <Card padded>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {([60, 180] as const).map((s) => (
              <button
                key={s}
                type="button"
                disabled={phase !== "idle" && phase !== "done"}
                onClick={() => {
                  setDurationSec(s);
                  setRemainingSec(s);
                }}
                className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                  durationSec === s
                    ? "border-accent bg-accent/15 text-accent"
                    : "border-line text-text-3"
                }`}
              >
                {s === 60 ? "1 min quick" : "3 min PVT-B"}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-1.5 text-xs text-text-3 cursor-pointer">
            <input
              type="checkbox"
              checked={isPractice}
              disabled={phase !== "idle" && phase !== "done"}
              onChange={(e) => setIsPractice(e.target.checked)}
              className="accent-accent"
            />
            Practice run
          </label>
        </div>

        <button
          type="button"
          onClick={phase === "idle" || phase === "done" ? start : handleTap}
          className={`flex h-52 w-full flex-col items-center justify-center rounded-xl border-2 transition-colors select-none ${
            phase === "stimulus"
              ? "border-danger bg-danger/15 text-danger"
              : phase === "waiting"
                ? "border-line bg-surface-2 text-text-2"
                : "border-accent/30 bg-surface-2/50 text-text-1 hover:border-accent"
          }`}
        >
          {phase === "idle" && (
            <>
              <span className="text-lg font-semibold">Start PVT</span>
              <span className="mt-1 text-xs text-text-3">Tap or press Space when the red timer starts</span>
            </>
          )}
          {phase === "waiting" && (
            <span className="text-sm text-text-3">Wait…</span>
          )}
          {phase === "stimulus" && (
            <span className="nums font-mono text-5xl font-bold">{liveMs}</span>
          )}
          {phase === "feedback" && (
            <span className="nums text-2xl font-semibold text-accent">{lastMsg}</span>
          )}
          {phase === "done" && summary && (
            <div className="space-y-1 text-center">
              <p className="nums text-4xl font-bold text-accent">{summary.medianRt} ms</p>
              <p className="text-xs text-text-3">
                Median RT · {summary.trialCount} trials · {summary.lapses} lapses · {summary.falseStarts} false starts
              </p>
              <p className="mt-2 text-xs text-text-2">Click to run again</p>
            </div>
          )}
        </button>

        <div className="flex items-center justify-between text-xs text-text-3">
          <span aria-live="polite">{lastMsg || "Ready"}</span>
          <div className="flex items-center gap-2">
            {phase !== "idle" && phase !== "done" && (
              <>
                <span className="nums">{remainingSec}s left</span>
                <Button size="sm" variant="secondary" onClick={() => void finishSession()}>
                  Finish now
                </Button>
              </>
            )}
            {saveState && <Badge tone={saveState === "Saved" ? "ok" : "danger"}>{saveState}</Badge>}
          </div>
        </div>
      </div>
    </Card>
  );
}
