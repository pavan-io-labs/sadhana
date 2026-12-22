import type { ReactNode } from "react";

import type { Dosha } from "@/lib/dosha";

/**
 * Small labels.
 *
 * Every badge carries text, never colour alone, so users with colour vision deficiency
 * or reading in bright sunlight get the exact same signal.
 */

export type BadgeTone =
  | "neutral"
  | "accent"
  | "ok"
  | "warn"
  | "danger"
  | "info"
  | Dosha;

const TONES: Record<BadgeTone, string> = {
  neutral: "border-line bg-surface-2/80 text-text-2",
  accent: "border-accent/30 bg-accent/8 text-accent",
  ok: "border-ok/30 bg-ok/8 text-ok",
  warn: "border-warn/30 bg-warn/8 text-warn",
  danger: "border-danger/30 bg-danger/8 text-danger",
  info: "border-info/30 bg-info/8 text-info",
  vata: "border-vata/30 bg-vata/8 text-vata",
  kapha: "border-kapha/30 bg-kapha/8 text-kapha",
  pitta: "border-pitta/30 bg-pitta/8 text-pitta",
};

export function Badge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[0.6875rem] font-medium tracking-[0.015em] whitespace-nowrap ${TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/** A filled dot, for legends where the badge would be too heavy. Always paired with text. */
export function Dot({ tone = "accent" }: { tone?: BadgeTone }) {
  const fill: Record<BadgeTone, string> = {
    neutral: "bg-text-3",
    accent: "bg-accent",
    ok: "bg-ok",
    warn: "bg-warn",
    danger: "bg-danger",
    info: "bg-info",
    vata: "bg-vata",
    kapha: "bg-kapha",
    pitta: "bg-pitta",
  };
  return <span aria-hidden className={`inline-block size-2 rounded-full ${fill[tone]}`} />;
}
