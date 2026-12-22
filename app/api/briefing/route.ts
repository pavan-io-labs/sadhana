/**
 * GET /api/briefing?kind=morning|evening — returns the composed briefing as JSON
 * from the unified day snapshot.
 */

import type { NextRequest } from "next/server";
import { z } from "zod";

import { guarded, ok, invalid } from "@/lib/api";
import { loadDaySnapshot } from "@/lib/snapshot";
import { parseSearchParams } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  kind: z.enum(["morning", "evening"]).default("morning"),
});

export async function GET(request: NextRequest) {
  return guarded(async () => {
    const parsed = parseSearchParams(querySchema, request.nextUrl.searchParams);
    if (!parsed.success) return invalid(parsed.error);

    const snapshot = await loadDaySnapshot();
    const briefing =
      parsed.data.kind === "evening"
        ? snapshot.briefingEvening
        : snapshot.briefingMorning;

    return ok(briefing);
  });
}
