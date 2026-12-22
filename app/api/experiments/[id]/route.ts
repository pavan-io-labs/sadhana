/**
 * PATCH  /api/experiments/[id] : update experiment status (active, completed, archived).
 * DELETE /api/experiments/[id] : delete an experiment and its cascaded logs.
 */

import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, guarded, invalid, ok, readJson } from "@/lib/api";
import { getDb, schema } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const patchSchema = z.object({
  status: z.enum(["active", "completed", "archived"]),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return guarded(async () => {
    const { id } = await context.params;
    const expId = Number(id);
    if (!Number.isInteger(expId) || expId <= 0) {
      return fail("Invalid experiment id.", 400);
    }

    const body = await readJson(request);
    if (!body.ok) return body.response;
    const parsed = patchSchema.safeParse(body.value);
    if (!parsed.success) return invalid(parsed.error);

    const db = await getDb();
    const updated = await db
      .update(schema.experiments)
      .set({ status: parsed.data.status })
      .where(eq(schema.experiments.id, expId))
      .returning();

    if (updated.length === 0) return fail("Experiment not found.", 404);
    return ok({ experiment: updated[0] });
  });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  return guarded(async () => {
    const { id } = await context.params;
    const expId = Number(id);
    if (!Number.isInteger(expId) || expId <= 0) {
      return fail("Invalid experiment id.", 400);
    }

    const db = await getDb();
    const deleted = await db
      .delete(schema.experiments)
      .where(eq(schema.experiments.id, expId))
      .returning({ id: schema.experiments.id });

    if (deleted.length === 0) return fail("Experiment not found.", 404);
    return ok({ deleted: true, id: expId });
  });
}
