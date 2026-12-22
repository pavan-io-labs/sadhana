/**
 * Briefing page: morning and evening composed prose backed by live day data.
 */

import Link from "next/link";
import { BlockIcon } from "@/components/blocks/block-icon";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { loadDaySnapshot } from "@/lib/snapshot";
import { minuteOfDayInZone } from "@/lib/time";

export const metadata = {
  title: "Briefing",
  description: "Morning anchors and evening review composed from today's actual logs.",
};

export default async function BriefingPage() {
  const now = new Date();
  const snapshot = await loadDaySnapshot(now);
  const nowMinute = minuteOfDayInZone(now, snapshot.timeZone);
  const isEvening = nowMinute > snapshot.plan.personal.bedtime - 120;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-text-1">Briefing</h1>
        <p className="nums mt-1 text-sm text-text-3">
          {snapshot.date} · {snapshot.completedBlocks}/{snapshot.totalBlocks} blocks complete
        </p>
      </header>

      <Card padded>
        <div className="mb-4 flex items-center gap-2">
          <BlockIcon name="sun" className="size-4 text-accent" />
          <h2 className="font-semibold text-text-1">Morning</h2>
          <Badge tone="accent">Today</Badge>
        </div>
        <div className="space-y-4">
          {snapshot.briefingMorning.sections.map((section, i) => (
            <div key={i}>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-text-3">
                {section.heading}
              </h3>
              {section.cardId && section.cardTitle ? (
                <p className="mt-1 text-sm leading-relaxed text-text-2">
                  <Link
                    href={`/science/${section.cardId}`}
                    className="font-semibold text-accent hover:underline"
                  >
                    {section.cardTitle}
                  </Link>{" "}
                  {section.cardTier ? (
                    <Badge tone="neutral" className="mr-1 align-middle text-[10px]">
                      {section.cardTier}
                    </Badge>
                  ) : null}
                  {section.body.replace(`${section.cardTitle} (${section.cardTier}): `, "")}
                </p>
              ) : (
                <p className="mt-1 text-sm leading-relaxed text-text-2">{section.body}</p>
              )}
            </div>
          ))}
        </div>
      </Card>

      {isEvening ? (
        <Card padded>
          <div className="mb-4 flex items-center gap-2">
            <BlockIcon name="moon" className="size-4 text-accent" />
            <h2 className="font-semibold text-text-1">Evening Review</h2>
          </div>
          <div className="space-y-4">
            {snapshot.briefingEvening.sections.map((section, i) => (
              <div key={i}>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-text-3">
                  {section.heading}
                </h3>
                <p className="mt-1 text-sm leading-relaxed text-text-2">{section.body}</p>
              </div>
            ))}
          </div>
        </Card>
      ) : (
        <Card padded className="border-line/50">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-text-3">
              <BlockIcon name="moon" className="size-4" />
              <p className="text-sm">Evening review opens 2 hours before bedtime.</p>
            </div>
            <details className="text-xs text-text-3">
              <summary className="cursor-pointer hover:text-text-2">Preview now</summary>
              <div className="mt-3 space-y-2 border-t border-line pt-3">
                {snapshot.briefingEvening.sections.map((section, i) => (
                  <p key={i} className="text-xs text-text-2">
                    <span className="font-semibold text-text-1">{section.heading}:</span>{" "}
                    {section.body}
                  </p>
                ))}
              </div>
            </details>
          </div>
        </Card>
      )}
    </div>
  );
}
