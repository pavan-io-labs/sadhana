/**
 * Deterministic natural-syntax Quick-Log parser (zero LLM required).
 *
 * Supported examples:
 * - "coffee", "coffee 9:30", "coffee 120mg 14:15", "tea", "matcha"
 * - "500ml", "water 250", "1l"
 * - "breakfast", "lunch 4", "dinner 20:30", "snack 2 16:00"
 * - "hr 54", "rhr 62"
 * - "sleep 23:15-6:15"
 * - "pvt", "practice", "train", "settings", "insights", "briefing"
 */

export type QuickLogAction =
  | {
      kind: "caffeine";
      label: string;
      source: string;
      milligrams: number;
      atMinute: number;
    }
  | {
      kind: "hydration";
      label: string;
      addMilliliters: number;
    }
  | {
      kind: "meal";
      label: string;
      mealKind: "breakfast" | "lunch" | "dinner" | "snack";
      size: number;
      atMinute: number;
    }
  | {
      kind: "hr";
      label: string;
      restingHr: number;
    }
  | {
      kind: "sleep";
      label: string;
      sleepMinute: number;
      wakeMinute: number;
    }
  | {
      kind: "navigate";
      label: string;
      href: string;
    };

const CAFFEINE_DEFAULTS: Record<string, number> = {
  coffee: 80,
  espresso: 65,
  tea: 30,
  chai: 40,
  matcha: 50,
  "energy-drink": 160,
  caffeine: 80,
};

const NAV_COMMANDS: { match: RegExp; label: string; href: string }[] = [
  { match: /^(pvt|vigilance)$/, label: "Open PVT (Mind Gym)", href: "/mindgym/pvt" },
  { match: /^(stroop|nback|gonogo|corsi|insight)$/, label: "Open Mind Gym", href: "/mindgym" },
  { match: /^(practice|meditate|breath|nidra)$/, label: "Open Practice Studio", href: "/practice" },
  { match: /^(train|workout|lift)$/, label: "Open Train", href: "/train" },
  { match: /^(nourish|food)$/, label: "Open Nourish", href: "/nourish" },
  { match: /^(insights|charts|stats)$/, label: "Open Insights", href: "/insights" },
  { match: /^(briefing|review)$/, label: "Open Briefing", href: "/briefing" },
  { match: /^(timeline|schedule)$/, label: "Open Timeline", href: "/timeline" },
  { match: /^(science|papers)$/, label: "Open Science", href: "/science" },
  { match: /^(settings|config)$/, label: "Open Settings", href: "/settings" },
];

function extractClock(text: string): number | null {
  const m = /\b(\d{1,2}):(\d{2})\b/.exec(text);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function parseQuickLog(raw: string, nowMinute: number): QuickLogAction | null {
  const text = raw.trim().toLowerCase();
  if (!text) return null;

  // Navigation shortcuts
  for (const cmd of NAV_COMMANDS) {
    if (cmd.match.test(text)) {
      return { kind: "navigate", label: cmd.label, href: cmd.href };
    }
  }

  // Sleep range: "sleep 23:15-6:30" or "23:15-6:30"
  const sleepMatch = /(?:sleep\s+)?(\d{1,2}):(\d{2})\s*[-–→to]+\s*(\d{1,2}):(\d{2})/.exec(text);
  if (sleepMatch) {
    const sh = Number(sleepMatch[1]);
    const sm = Number(sleepMatch[2]);
    const wh = Number(sleepMatch[3]);
    const wm = Number(sleepMatch[4]);
    if (sh <= 23 && sm <= 59 && wh <= 23 && wm <= 59) {
      const sRaw = sh * 60 + sm;
      const sleepMinute = sRaw < 600 ? sRaw + 1440 : sRaw;
      const wakeMinute = wh * 60 + wm;
      return {
        kind: "sleep",
        label: `Log sleep ${sleepMatch[1]}:${sleepMatch[2]} → ${sleepMatch[3]}:${sleepMatch[4]}`,
        sleepMinute,
        wakeMinute,
      };
    }
  }

  // Hydration: "500ml", "1l", "water 300"
  const literMatch = /\b(\d+(?:\.\d+)?)\s*l(?:iters?|itres?)?\b/.exec(text);
  if (literMatch) {
    const ml = Math.round(Number(literMatch[1]) * 1000);
    if (ml > 0 && ml <= 5000) {
      return { kind: "hydration", label: `Add ${ml} ml water`, addMilliliters: ml };
    }
  }
  const mlMatch = /^(?:water\s+)?(\d{2,4})\s*(?:ml)?$/.exec(text);
  if (mlMatch && (text.includes("water") || text.includes("ml"))) {
    const ml = Number(mlMatch[1]);
    if (ml > 0 && ml <= 5000) {
      return { kind: "hydration", label: `Add ${ml} ml water`, addMilliliters: ml };
    }
  }

  // Resting HR: "hr 54", "rhr 62"
  const hrMatch = /^(?:r?hr|pulse)\s+(\d{2,3})$/.exec(text);
  if (hrMatch) {
    const hr = Number(hrMatch[1]);
    if (hr >= 25 && hr <= 220) {
      return { kind: "hr", label: `Log resting HR ${hr} bpm`, restingHr: hr };
    }
  }

  // Caffeine: "coffee", "tea 15:30", "coffee 120mg 9:00"
  for (const [source, defaultMg] of Object.entries(CAFFEINE_DEFAULTS)) {
    if (new RegExp(`\\b${source}\\b`).test(text)) {
      const mgMatch = /\b(\d{1,3})\s*mg\b/.exec(text);
      const milligrams = mgMatch ? Math.min(1000, Number(mgMatch[1])) : defaultMg;
      const atMinute = extractClock(text) ?? Math.round(nowMinute);
      return {
        kind: "caffeine",
        label: `Log ${source} (${milligrams} mg)`,
        source,
        milligrams,
        atMinute,
      };
    }
  }

  // Meals: "breakfast", "lunch 4", "dinner 20:00", "snack 2"
  const mealMatch = /\b(breakfast|lunch|dinner|snack)\b/.exec(text);
  if (mealMatch) {
    const mealKind = mealMatch[1] as "breakfast" | "lunch" | "dinner" | "snack";
    const withoutClock = text.replace(/\b\d{1,2}:\d{2}\b/, "");
    const sizeMatch = /\b([1-5])\b/.exec(withoutClock);
    const size = sizeMatch ? Number(sizeMatch[1]) : 3;
    const atMinute = extractClock(text) ?? Math.round(nowMinute);
    return {
      kind: "meal",
      label: `Log ${mealKind} (size ${size}/5)`,
      mealKind,
      size,
      atMinute,
    };
  }

  return null;
}
