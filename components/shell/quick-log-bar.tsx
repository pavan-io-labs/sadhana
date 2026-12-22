"use client";

/**
 * Global Quick-Log command bar (Cmd/Ctrl+K or floating "+" trigger).
 * Uses deterministic parsing in lib/quicklog.ts (zero LLM, zero latency).
 */

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { ApiResponse } from "@/lib/api";
import { parseQuickLog } from "@/lib/quicklog";
import { calendarDateInZone, minuteOfDayInZone, toISODate } from "@/lib/time";

export function QuickLogBar({ timeZone }: { timeZone: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setFeedback(null);
        setOpen((v) => !v);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (open) {
      const id = setTimeout(() => inputRef.current?.focus(), 20);
      return () => clearTimeout(id);
    }
  }, [open]);

  const now = useMemo(() => new Date(), [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const nowMinute = minuteOfDayInZone(now, timeZone);
  const todayISO = toISODate(calendarDateInZone(now, timeZone));
  const action = useMemo(() => parseQuickLog(query, nowMinute), [query, nowMinute]);

  const execute = async () => {
    if (!action || busy) return;
    if (action.kind === "navigate") {
      setOpen(false);
      setQuery("");
      router.push(action.href);
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      let resp: Response;
      if (action.kind === "caffeine") {
        resp = await fetch("/api/nourish/caffeine", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            date: todayISO,
            atMinute: action.atMinute,
            milligrams: action.milligrams,
            source: action.source,
          }),
        });
      } else if (action.kind === "hydration") {
        resp = await fetch("/api/nourish/hydration", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            date: todayISO,
            addMilliliters: action.addMilliliters,
          }),
        });
      } else if (action.kind === "meal") {
        resp = await fetch("/api/nourish/meal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            date: todayISO,
            kind: action.mealKind,
            size: action.size,
            atMinute: action.atMinute,
          }),
        });
      } else if (action.kind === "hr") {
        resp = await fetch("/api/logs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ date: todayISO, restingHr: action.restingHr }),
        });
      } else {
        resp = await fetch("/api/logs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            date: todayISO,
            sleepMinute: action.sleepMinute,
            wakeMinute: action.wakeMinute,
          }),
        });
      }

      const payload = (await resp.json()) as ApiResponse<unknown>;
      if (!payload.ok) {
        setFeedback({ ok: false, text: payload.error });
        return;
      }
      setFeedback({ ok: true, text: `Logged: ${action.label}` });
      setQuery("");
      router.refresh();
      setTimeout(() => setOpen(false), 650);
    } catch {
      setFeedback({ ok: false, text: "Could not reach server." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setFeedback(null);
          setOpen(true);
        }}
        aria-label="Open Quick Log (Cmd+K)"
        className="fixed bottom-20 right-4 z-30 flex h-10 items-center gap-1.5 rounded-full border border-line-strong bg-surface-1/95 px-3.5 text-xs font-medium text-text-1 shadow-popover backdrop-blur hover:border-accent/60 lg:bottom-6 lg:right-6 transition-colors"
      >
        <span className="text-accent text-base leading-none">+</span>
        <span>Quick log</span>
        <kbd className="hidden sm:inline rounded border border-line bg-surface-2 px-1.5 py-0.5 text-[10px] text-text-3">
          ⌘K
        </kbd>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-surface-0/75 px-4 pt-24 backdrop-blur-xs"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-line bg-surface-1 p-4 shadow-popover"
            onClick={(e) => e.stopPropagation()}
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void execute();
              }}
              className="flex gap-2"
            >
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="coffee 9:30 · 500ml · lunch 4 · hr 54 · pvt"
                className="field flex-1 text-sm"
              />
              <Button type="submit" disabled={!action || busy}>
                {busy ? "…" : "Run"}
              </Button>
            </form>

            <div className="mt-3 flex min-h-7 items-center justify-between gap-2 text-xs">
              {action ? (
                <div className="flex items-center gap-2">
                  <Badge tone="accent">{action.kind}</Badge>
                  <span className="text-text-1">{action.label}</span>
                </div>
              ) : (
                <span className="text-text-3">
                  Deterministic local capture. Zero API key, works offline.
                </span>
              )}
              {feedback && (
                <span className={feedback.ok ? "text-ok" : "text-danger"}>{feedback.text}</span>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
