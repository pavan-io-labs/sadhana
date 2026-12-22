"use client";

/**
 * Insight & Reframe — daily insight puzzle + cognitive reappraisal journal.
 */

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { puzzleOfDay, reframeOfDay } from "@/data/puzzles";
import { insightPrimary, metricsToRecord, scoreInsight } from "@/lib/scoring";
import { saveGameResult } from "./shared";

export function InsightGame({ date, currentMinute }: { date: string; currentMinute: number }) {
  const router = useRouter();
  const puzzle = puzzleOfDay(date);
  const prompt = reframeOfDay(date);
  const [showHint, setShowHint] = useState(false);
  const [showAnswer, setShowAnswer] = useState(false);
  const [solved, setSolved] = useState<boolean | null>(null);
  const [reframeText, setReframeText] = useState("");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [saveState, setSaveState] = useState("");
  const startRef = useRef<number>(0);

  useEffect(() => {
    startRef.current = Date.now();
    const id = setInterval(() => {
      setElapsedSec(Math.round((Date.now() - startRef.current) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const save = async (didSolve: boolean) => {
    setSolved(didSolve);
    setShowAnswer(true);
    const solveSec = Math.max(1, Math.round((Date.now() - startRef.current) / 1000));
    const reframes = reframeText.trim().length > 0 ? 1 : 0;
    const metrics = scoreInsight(solveSec, didSolve, puzzle.difficulty, reframes);
    const res = await saveGameResult({
      date,
      game: "insight",
      atMinute: Math.round(currentMinute),
      durationSeconds: solveSec,
      primaryMetric: insightPrimary(metrics),
      metrics: metricsToRecord(metrics),
      isPractice: false,
      notes: reframeText.trim(),
    });
    setSaveState(res.ok ? "Saved" : res.error);
    if (res.ok) router.refresh();
  };

  return (
    <div className="space-y-4">
      <Card padded>
        <div className="flex items-center justify-between gap-2 mb-3">
          <Badge tone="accent">Daily puzzle · Difficulty {puzzle.difficulty}/5</Badge>
          <span className="nums text-xs text-text-3">{elapsedSec}s</span>
        </div>
        <p className="text-sm leading-relaxed text-text-1">{puzzle.text}</p>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => setShowHint((v) => !v)}>
            {showHint ? "Hide hint" : "Show hint"}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setShowAnswer((v) => !v)}>
            {showAnswer ? "Hide answer" : "Reveal answer"}
          </Button>
        </div>

        {showHint && (
          <p className="mt-3 rounded-lg bg-surface-2/60 p-3 text-xs text-text-2">
            Hint: {puzzle.hint}
          </p>
        )}
        {showAnswer && (
          <p className="mt-3 rounded-lg border border-accent/30 bg-accent/5 p-3 text-sm text-text-1">
            {puzzle.answer}
          </p>
        )}
      </Card>

      <Card padded>
        <h3 className="text-sm font-semibold text-text-1 mb-1">Cognitive reframe</h3>
        <p className="text-xs text-text-3 mb-2">{prompt.scenario}</p>
        <p className="rounded-md bg-surface-2/50 px-3 py-2 text-xs italic text-text-2 mb-3">
          &ldquo;{prompt.negativeThought}&rdquo;
        </p>
        <ul className="mb-3 space-y-1 text-xs text-text-3 list-disc pl-4">
          {prompt.guidingQuestions.map((q, i) => (
            <li key={i}>{q}</li>
          ))}
        </ul>
        <textarea
          rows={3}
          value={reframeText}
          onChange={(e) => setReframeText(e.target.value)}
          placeholder="Write a more balanced reframe..."
          className="field w-full text-sm"
        />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            <Button size="sm" onClick={() => void save(true)} disabled={solved !== null}>
              Solved, save
            </Button>
            <Button size="sm" variant="secondary" onClick={() => void save(false)} disabled={solved !== null}>
              Save without solving
            </Button>
          </div>
          {saveState && <Badge tone={saveState === "Saved" ? "ok" : "danger"}>{saveState}</Badge>}
        </div>
      </Card>
    </div>
  );
}
