"use client";

/**
 * Guided Focus Runner: calm, low-glare sequential timer for walking through today's
 * uncompleted blocks with optional Web Audio transition tones and Wake Lock support.
 */

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BlockIcon } from "@/components/blocks/block-icon";
import { Button } from "@/components/ui/button";
import type { CompletionMap } from "@/lib/blocks";
import type { ResolvedBlock } from "@/lib/schedule";

function playChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(396, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(264, ctx.currentTime + 1.4);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.14, ctx.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.8);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.9);
  } catch {
    // Audio playback is optional.
  }
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

export function FocusRunner({
  date,
  entries,
  completions,
}: {
  date: string;
  entries: readonly ResolvedBlock[];
  completions: CompletionMap;
}) {
  const router = useRouter();
  const [active, setActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [index, setIndex] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [marking, setMarking] = useState(false);
  const wakeLockRef = useRef<{ release?: () => Promise<void> } | null>(null);

  const queue = useMemo(
    () => entries.filter((e) => !completions[e.block.id]),
    [entries, completions],
  );

  const current = queue[index] ?? null;

  const releaseWakeLock = useCallback(() => {
    void wakeLockRef.current?.release?.().catch(() => {});
    wakeLockRef.current = null;
  }, []);

  const requestWakeLock = useCallback(() => {
    if (typeof navigator !== "undefined" && "wakeLock" in navigator) {
      const wl = (navigator as unknown as { wakeLock: { request: (t: string) => Promise<{ release: () => Promise<void> }> } }).wakeLock;
      void wl.request("screen").then((lock) => {
        wakeLockRef.current = lock;
      }).catch(() => {});
    }
  }, []);

  const openRunner = () => {
    if (queue.length === 0) return;
    setIndex(0);
    setRemaining(Math.max(60, queue[0].block.durationMinutes * 60));
    setPaused(false);
    setActive(true);
    requestWakeLock();
  };

  const closeRunner = useCallback(() => {
    setActive(false);
    setPaused(false);
    releaseWakeLock();
  }, [releaseWakeLock]);

  useEffect(() => {
    if (!active || paused || !current) return;
    const id = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          if (soundOn) playChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [active, paused, current, soundOn]);

  useEffect(() => () => releaseWakeLock(), [releaseWakeLock]);

  const markAndAdvance = async (status: "done" | "skipped") => {
    if (!current || marking) return;
    setMarking(true);
    try {
      await fetch("/api/blocks/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          blockId: current.block.id,
          status,
          mode: "set",
        }),
      });
      if (soundOn && status === "done") playChime();
      router.refresh();
      const nextIdx = index + 1;
      if (nextIdx >= queue.length) {
        closeRunner();
      } else {
        setIndex(nextIdx);
        setRemaining(Math.max(60, queue[nextIdx].block.durationMinutes * 60));
        setPaused(false);
      }
    } finally {
      setMarking(false);
    }
  };

  if (!active) {
    return (
      <Button
        size="sm"
        variant="secondary"
        disabled={queue.length === 0}
        onClick={openRunner}
      >
        {queue.length === 0 ? "All blocks done" : `Start focus (${queue.length} left)`}
      </Button>
    );
  }

  if (!current) return null;

  const totalSec = Math.max(60, current.block.durationMinutes * 60);
  const progress = Math.min(1, Math.max(0, (totalSec - remaining) / totalSec));
  const r = 82;
  const c = 2 * Math.PI * r;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Focus Runner"
      className="fixed inset-0 z-50 flex flex-col justify-between bg-surface-0 p-6 sm:p-10"
    >
      <div className="flex items-center justify-between text-xs text-text-3">
        <span className="nums uppercase tracking-wider">
          Step {index + 1} of {queue.length}
        </span>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            className="text-text-3 hover:text-text-1"
          >
            Tone: {soundOn ? "on" : "off"}
          </button>
          <button
            type="button"
            onClick={closeRunner}
            className="text-text-2 hover:text-text-1"
          >
            Exit
          </button>
        </div>
      </div>

      <div className="mx-auto flex max-w-md flex-col items-center text-center">
        <div className="relative mb-6">
          <svg width="196" height="196" className="-rotate-90">
            <circle
              cx="98"
              cy="98"
              r={r}
              fill="none"
              stroke="var(--surface-2)"
              strokeWidth="4"
            />
            <circle
              cx="98"
              cy="98"
              r={r}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="4"
              strokeLinecap="round"
              strokeDasharray={c}
              strokeDashoffset={c * (1 - progress)}
              className="transition-[stroke-dashoffset] duration-700"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <BlockIcon name={current.block.icon} className="mb-2 size-5 text-accent" />
            <span className="nums font-mono text-4xl font-semibold tracking-tight text-text-1">
              {formatTimer(remaining)}
            </span>
          </div>
        </div>

        <h2 className="text-xl font-semibold tracking-tight text-text-1">
          {current.block.title}
        </h2>
        {current.block.detail ? (
          <p className="mt-2 text-sm leading-relaxed text-text-3">{current.block.detail}</p>
        ) : null}

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button variant="secondary" onClick={() => setPaused((p) => !p)}>
            {paused ? "Resume" : "Pause"}
          </Button>
          <Button variant="secondary" onClick={() => void markAndAdvance("skipped")} disabled={marking}>
            Skip
          </Button>
          <Button onClick={() => void markAndAdvance("done")} disabled={marking}>
            {marking ? "Saving..." : "Complete"}
          </Button>
        </div>
      </div>

      <div className="text-center text-xs text-text-3">
        {index + 1 < queue.length ? (
          <span>Next: {queue[index + 1].block.title}</span>
        ) : (
          <span>Final block in today&apos;s queue</span>
        )}
      </div>
    </div>
  );
}
