/**
 * GET  /api/experiments — list experiments with attached logs and permutation analysis.
 * POST /api/experiments — start a new N-of-1 crossover experiment from a protocol.
 */

import { desc, eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, guarded, invalid, ok, readJson } from "@/lib/api";
import { getDb, schema } from "@/lib/db";
import {
  analyzeCrossover,
  protocolBySlug,
  type ExperimentAnalysis,
} from "@/lib/experiments";
import { renderSettings } from "@/lib/settings";
import { calendarDateInZone, toISODate } from "@/lib/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createSchema = z.object({
  protocolSlug: z.string().trim().min(1).max(60),
  startedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  durationDays: z.coerce.number().int().min(4).max(90).optional(),
});

export type ExperimentSummary = typeof schema.experiments.$inferSelect & {
  logs: (typeof schema.experimentLogs.$inferSelect)[];
  analysis: ExperimentAnalysis;
};

export async function GET() {
  return guarded(async () => {
    const db = await getDb();
    const rows = await db
      .select()
      .from(schema.experiments)
      .orderBy(desc(schema.experiments.id));

    const out: ExperimentSummary[] = [];
    for (const exp of rows) {
      const logs = await db
        .select()
        .from(schema.experimentLogs)
        .where(eq(schema.experimentLogs.experimentId, exp.id))
        .orderBy(desc(schema.experimentLogs.date));
      const proto = protocolBySlug(exp.protocolSlug);
      const samples = logs
        .filter((l) => l.value !== null)
        .map((l) => ({ date: l.date, arm: l.arm, value: l.value! }));
      out.push({
        ...exp,
        logs,
        analysis: analyzeCrossover(samples, proto?.lowerIsBetter ?? false),
      });
    }
    return ok({ experiments: out });
  });
}

export async function POST(request: NextRequest) {
  return guarded(async () => {
    const body = await readJson(request);
    if (!body.ok) return body.response;

    const parsed = createSchema.safeParse(body.value);
    if (!parsed.success) return invalid(parsed.error);

    const protocol = protocolBySlug(parsed.data.protocolSlug);
    if (!protocol) return fail("Unknown experiment protocol.", 404);

    const settings = await renderSettings();
    const startedOn =
      parsed.data.startedOn ?? toISODate(calendarDateInZone(new Date(), settings.timeZone));

    const db = await getDb();
    const [created] = await db
      .insert(schema.experiments)
      .values({
        protocolSlug: protocol.slug,
        title: protocol.title,
        armA: protocol.armA,
        armB: protocol.armB,
        outcomeMetric: protocol.outcomeMetric,
        startedOn,
        durationDays: parsed.data.durationDays ?? protocol.defaultDays,
        status: "active",
      })
      .returning();

    return ok({ experiment: created }, { status: 201 });
  });
}
