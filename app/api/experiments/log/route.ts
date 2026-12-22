/**
 * POST /api/experiments/log — record or update one day's arm A/B observation.
 */

import type { NextRequest } from "next/server";
import { z } from "zod";
import { guarded, invalid, ok, readJson } from "@/lib/api";
import { getDb, schema } from "@/lib/db";
import { isoDateSchema } from "@/lib/validators";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const logSchema = z.object({
  experimentId: z.coerce.number().int().positive(),
  date: isoDateSchema,
  arm: z.enum(["A", "B"]),
  value: z.coerce.number().nullable(),
  note: z.string().trim().max(400).default(""),
});

export async function POST(request: NextRequest) {
  return guarded(async () => {
    const body = await readJson(request);
    if (!body.ok) return body.response;

    const parsed = logSchema.safeParse(body.value);
    if (!parsed.success) return invalid(parsed.error);

    const db = await getDb();
    const [row] = await db
      .insert(schema.experimentLogs)
      .values({
        experimentId: parsed.data.experimentId,
        date: parsed.data.date,
        arm: parsed.data.arm,
        value: parsed.data.value,
        note: parsed.data.note,
      })
      .onConflictDoUpdate({
        target: [schema.experimentLogs.experimentId, schema.experimentLogs.date],
        set: {
          arm: parsed.data.arm,
          value: parsed.data.value,
          note: parsed.data.note,
        },
      })
      .returning();

    return ok({ log: row });
  });
}
