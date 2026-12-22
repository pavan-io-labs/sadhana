import type { ApiResponse } from "@/lib/api";
import type { GameId } from "@/lib/db/schema";

export async function saveGameResult(payload: {
  date: string;
  game: GameId;
  atMinute: number;
  durationSeconds: number;
  primaryMetric: number | null;
  metrics: Record<string, number | null>;
  isPractice: boolean;
  notes?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const resp = await fetch("/api/games", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = (await resp.json()) as ApiResponse<unknown>;
    if (!json.ok) return { ok: false, error: json.error };
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not save result to server." };
  }
}
