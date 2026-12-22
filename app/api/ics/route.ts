/**
 * GET /api/ics?date=YYYY-MM-DD&days=14 — download resolved solar-adjusted routine blocks as .ics.
 */

import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

import { fail, invalid } from "@/lib/api";
import { ensureRoutine } from "@/lib/blocks";
import { buildDayPlans } from "@/lib/day";
import { generateMultiDayIcs } from "@/lib/ics";
import { resolveDay } from "@/lib/schedule";
import { dayInputFromSettings, renderSettings } from "@/lib/settings";
import { calendarDateInZone, parseISODate, toISODate } from "@/lib/time";
import { parseSearchParams } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const icsQuerySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  days: z.coerce.number().int().min(1).max(30).default(1),
});

export async function GET(request: NextRequest) {
  const parsed = parseSearchParams(icsQuerySchema, request.nextUrl.searchParams);
  if (!parsed.success) return invalid(parsed.error);

  try {
    const [settings, routine] = await Promise.all([renderSettings(), ensureRoutine()]);
    const startDate = parsed.data.date
      ? parseISODate(parsed.data.date)
      : calendarDateInZone(new Date(), settings.timeZone);

    const plans = buildDayPlans(startDate, parsed.data.days, dayInputFromSettings(settings));
    const dayBlocks = plans.map((plan) => {
      const resolved = resolveDay(plan, routine.blocks);
      return {
        date: parseISODate(plan.date),
        blocks: resolved.entries.map((entry) => ({
          title: entry.block.title,
          startMinute: entry.start,
          durationMinutes: entry.block.durationMinutes,
          description: entry.block.detail || undefined,
          leadMinutes: entry.block.notify ? entry.block.notifyLeadMinutes : 5,
        })),
      };
    });

    const icsContent = generateMultiDayIcs(dayBlocks, settings.timeZone);
    const filename =
      parsed.data.days > 1
        ? `sadhana-${toISODate(startDate)}-${parsed.data.days}d.ics`
        : `sadhana-${toISODate(startDate)}.ics`;

    return new NextResponse(icsContent, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    return fail(String(err), 500);
  }
}
