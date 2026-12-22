"use client";

/**
 * Interactive practice studio launcher mounting all five guided practice tools
 * inside one calm tabbed surface.
 */

import { useState } from "react";
import { BlockIcon } from "@/components/blocks/block-icon";
import { AbhyangaChecklist } from "@/components/practice/abhyanga-checklist";
import { BreathPacer } from "@/components/practice/breath-pacer";
import { SuryaNamaskarCounter } from "@/components/practice/surya-namaskar";
import { PracticeTimer } from "@/components/practice/timer";
import { YogaNidraTimer } from "@/components/practice/yoga-nidra";

type TabId = "timer" | "breath" | "nidra" | "surya" | "abhyanga";

const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: "timer", label: "Meditation", icon: "lotus" },
  { id: "breath", label: "Breath", icon: "wind" },
  { id: "nidra", label: "Nidra / NSDR", icon: "moon" },
  { id: "surya", label: "Surya Namaskar", icon: "sun" },
  { id: "abhyanga", label: "Abhyanga", icon: "oil" },
];

export function PracticeStudio({ date }: { date: string }) {
  const [tab, setTab] = useState<TabId>("timer");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Practice tools">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
              tab === t.id
                ? "border-accent bg-accent/12 text-accent"
                : "border-line text-text-3 hover:border-accent/40 hover:text-text-2"
            }`}
          >
            <BlockIcon name={t.icon} className="size-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      {tab === "timer" && (
        <PracticeTimer
          date={date}
          practiceSlug="meditation"
          kind="meditation"
          defaultSeconds={600}
          label="Seated Meditation"
        />
      )}
      {tab === "breath" && <BreathPacer date={date} rounds={10} />}
      {tab === "nidra" && <YogaNidraTimer date={date} />}
      {tab === "surya" && <SuryaNamaskarCounter date={date} target={12} />}
      {tab === "abhyanga" && <AbhyangaChecklist date={date} />}
    </div>
  );
}
