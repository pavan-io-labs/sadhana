/**
 * POST   /api/import — validated transactional JSON import (merge or replace).
 * DELETE /api/import — wipe all user data (requires x-confirm-wipe: yes-wipe-everything).
 */

import type { NextRequest } from "next/server";
import { z } from "zod";
import { guarded, fail, invalid, ok, readJson } from "@/lib/api";
import { getDb, schema } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const importSchema = z.object({
  mode: z.enum(["merge", "replace"]).default("merge"),
  data: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
});

const IMPORT_ORDER = [
  { key: "settings", table: schema.settings },
  { key: "routines", table: schema.routines },
  { key: "blocks", table: schema.blocks },
  { key: "dayLogs", table: schema.dayLogs },
  { key: "blockCompletions", table: schema.blockCompletions },
  { key: "workouts", table: schema.workouts },
  { key: "workoutSets", table: schema.workoutSets },
  { key: "practiceSessions", table: schema.practiceSessions },
  { key: "meals", table: schema.meals },
  { key: "caffeineLogs", table: schema.caffeineLogs },
  { key: "hydrationLogs", table: schema.hydrationLogs },
  { key: "gameResults", table: schema.gameResults },
  { key: "papers", table: schema.papers },
  { key: "scienceNotes", table: schema.scienceNotes },
  { key: "experiments", table: schema.experiments },
  { key: "experimentLogs", table: schema.experimentLogs },
] as const;

export async function POST(request: NextRequest) {
  return guarded(async () => {
    const body = await readJson(request);
    if (!body.ok) return body.response;

    const parsed = importSchema.safeParse(body.value);
    if (!parsed.success) return invalid(parsed.error);

    const { mode, data } = parsed.data;
    const db = await getDb();
    const counts: Record<string, number> = {};

    await db.transaction(async (tx) => {
      if (mode === "replace") {
        // Delete child tables before parents.
        await tx.delete(schema.experimentLogs);
        await tx.delete(schema.experiments);
        await tx.delete(schema.scienceNotes);
        await tx.delete(schema.papers);
        await tx.delete(schema.gameResults);
        await tx.delete(schema.hydrationLogs);
        await tx.delete(schema.caffeineLogs);
        await tx.delete(schema.meals);
        await tx.delete(schema.practiceSessions);
        await tx.delete(schema.workoutSets);
        await tx.delete(schema.workouts);
        await tx.delete(schema.blockCompletions);
        await tx.delete(schema.dayLogs);
        await tx.delete(schema.blocks);
        await tx.delete(schema.routines);
        await tx.delete(schema.settings);
      }

      for (const { key, table } of IMPORT_ORDER) {
        const rows = data[key];
        if (!rows || rows.length === 0) continue;

        let inserted = 0;
        for (const row of rows) {
          // Use conflict-safe insert so merge mode stays idempotent.
          await tx
            .insert(table as typeof schema.dayLogs)
            .values(row as never)
            .onConflictDoNothing();
          inserted += 1;
        }
        counts[key] = inserted;
      }
    });

    const total = Object.values(counts).reduce((s, n) => s + n, 0);
    return ok({ imported: true, mode, total, counts });
  });
}

export async function DELETE(request: NextRequest) {
  return guarded(async () => {
    const confirm = request.headers.get("x-confirm-wipe");
    if (confirm !== "yes-wipe-everything") {
      return fail(
        "Wipe requires x-confirm-wipe: yes-wipe-everything header",
        400,
      );
    }

    const db = await getDb();

    // Delete in dependency order inside a transaction.
    await db.transaction(async (tx) => {
      await tx.delete(schema.experimentLogs);
      await tx.delete(schema.experiments);
      await tx.delete(schema.scienceNotes);
      await tx.delete(schema.papers);
      await tx.delete(schema.searchCache);
      await tx.delete(schema.gameResults);
      await tx.delete(schema.hydrationLogs);
      await tx.delete(schema.caffeineLogs);
      await tx.delete(schema.meals);
      await tx.delete(schema.practiceSessions);
      await tx.delete(schema.workoutSets);
      await tx.delete(schema.workouts);
      await tx.delete(schema.blockCompletions);
      await tx.delete(schema.dayLogs);
      await tx.delete(schema.blocks);
      await tx.delete(schema.routines);
      await tx.delete(schema.notificationLog);
      await tx.delete(schema.pushSubscriptions);
    });

    return ok({ wiped: true, note: "All data wiped except settings." });
  });
}
