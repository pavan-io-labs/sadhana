/**
 * DELETE /api/science/notes/[id] : delete a personal annotation.
 */

import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { fail, guarded, ok } from "@/lib/api";
import { getDb, schema } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return guarded(async () => {
    const { id } = await context.params;
    const noteId = Number(id);
    if (!Number.isInteger(noteId) || noteId <= 0) {
      return fail("Invalid note id.", 400);
    }

    const db = await getDb();
    const deleted = await db
      .delete(schema.scienceNotes)
      .where(eq(schema.scienceNotes.id, noteId))
      .returning({ id: schema.scienceNotes.id });

    if (deleted.length === 0) {
      return fail("Note not found.", 404);
    }
    return ok({ deleted: true, id: noteId });
  });
}
