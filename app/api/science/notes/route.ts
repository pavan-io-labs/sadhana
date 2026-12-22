/**
 * GET  /api/science/notes?cardId=<id> : list personal notes for an evidence card.
 * POST /api/science/notes             : create a note attached to an evidence card.
 */

import { desc, eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, guarded, invalid, ok, readJson } from "@/lib/api";
import { findCard } from "@/data/science-cards";
import { getDb, schema } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createNoteSchema = z.object({
  cardId: z.string().trim().min(1).max(80),
  body: z.string().trim().min(1).max(4000),
});

export async function GET(request: NextRequest) {
  return guarded(async () => {
    const cardId = request.nextUrl.searchParams.get("cardId")?.trim();
    if (!cardId) return fail("Missing cardId query parameter.", 400);

    const db = await getDb();
    const notes = await db
      .select()
      .from(schema.scienceNotes)
      .where(eq(schema.scienceNotes.cardId, cardId))
      .orderBy(desc(schema.scienceNotes.createdAt), desc(schema.scienceNotes.id));

    return ok({ notes });
  });
}

export async function POST(request: NextRequest) {
  return guarded(async () => {
    const body = await readJson(request);
    if (!body.ok) return body.response;

    const parsed = createNoteSchema.safeParse(body.value);
    if (!parsed.success) return invalid(parsed.error);

    if (!findCard(parsed.data.cardId)) {
      return fail("Unknown evidence card.", 404);
    }

    const db = await getDb();
    const [note] = await db
      .insert(schema.scienceNotes)
      .values({
        cardId: parsed.data.cardId,
        body: parsed.data.body,
      })
      .returning();

    return ok({ note }, { status: 201 });
  });
}
