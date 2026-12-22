/**
 * PATCH  /api/literature/[id] : update a saved paper's note.
 * DELETE /api/literature/[id] : remove a saved paper from the library.
 */

import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, guarded, invalid, ok, readJson } from "@/lib/api";
import { getDb, schema } from "@/lib/db";
import { deletePaper } from "@/lib/literature";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchSchema = z.object({
  note: z.string().trim().max(4000),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return guarded(async () => {
    const { id } = await context.params;
    const paperId = Number(id);
    if (!Number.isInteger(paperId) || paperId <= 0) {
      return fail("Invalid paper id.", 400);
    }

    const body = await readJson(request);
    if (!body.ok) return body.response;
    const parsed = patchSchema.safeParse(body.value);
    if (!parsed.success) return invalid(parsed.error);

    const db = await getDb();
    const updated = await db
      .update(schema.papers)
      .set({ note: parsed.data.note })
      .where(eq(schema.papers.id, paperId))
      .returning({ id: schema.papers.id, note: schema.papers.note });

    if (updated.length === 0) return fail("Paper not found.", 404);
    return ok({ paper: updated[0] });
  });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return guarded(async () => {
    const { id } = await context.params;
    const paperId = Number(id);
    if (!Number.isInteger(paperId) || paperId <= 0) {
      return fail("Invalid paper id.", 400);
    }

    const result = await deletePaper(paperId);
    if ((result.rowsAffected ?? 0) === 0) return fail("Paper not found.", 404);
    return ok({ deleted: true, id: paperId });
  });
}
