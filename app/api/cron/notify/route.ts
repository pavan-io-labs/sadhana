/**
 * POST /api/cron/notify — scheduled Web Push delivery endpoint.
 *
 * Protected by SADHANA_CRON_SECRET (Bearer token or x-cron-secret header).
 * Evaluates notificationsDue() against each subscription's timezone and records
 * sent deliveries in notification_log so reminders never fire twice.
 */

import type { NextRequest } from "next/server";
import { timingSafeEqualStr } from "@/lib/auth";
import { fail, guarded, ok } from "@/lib/api";
import { ensureRoutine } from "@/lib/blocks";
import { buildDayPlan } from "@/lib/day";
import { getDb, schema } from "@/lib/db";
import { notificationsDue, resolveDay } from "@/lib/schedule";
import { dayInputFromSettings, renderSettings } from "@/lib/settings";
import { calendarDateInZone, minuteOfDayInZone, toISODate } from "@/lib/time";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  return guarded(async () => {
    const secret = process.env.SADHANA_CRON_SECRET;
    if (!secret) {
      return fail("SADHANA_CRON_SECRET is not configured.", 503);
    }

    const auth = request.headers.get("authorization") ?? "";
    const bearer = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    const headerSecret = request.headers.get("x-cron-secret") ?? bearer;
    if (!timingSafeEqualStr(headerSecret, secret)) {
      return fail("Unauthorized cron invocation.", 401);
    }

    const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    const subject = process.env.VAPID_SUBJECT || "mailto:admin@localhost";
    if (!publicKey || !privateKey) {
      return fail("VAPID keys are not configured.", 503);
    }

    const webpush = await import("web-push");
    webpush.setVapidDetails(subject, publicKey, privateKey);

    const db = await getDb();
    const [settings, routine, subscriptions] = await Promise.all([
      renderSettings(),
      ensureRoutine(),
      db.select().from(schema.pushSubscriptions),
    ]);

    if (subscriptions.length === 0) {
      return ok({ sent: 0, checked: 0, note: "No push subscriptions registered." });
    }

    const now = new Date();
    const windowMinutes = 10;
    let sent = 0;

    for (const sub of subscriptions) {
      const tz = sub.timeZone || settings.timeZone;
      const date = calendarDateInZone(now, tz);
      const iso = toISODate(date);
      const nowMin = minuteOfDayInZone(now, tz);
      const plan = buildDayPlan(date, { ...dayInputFromSettings(settings), timeZone: tz });
      const resolved = resolveDay(plan, routine.blocks);
      const due = notificationsDue(resolved, nowMin - windowMinutes, nowMin + 1);

      for (const item of due) {
        const inserted = await db
          .insert(schema.notificationLog)
          .values({ date: iso, blockId: item.entry.block.id, kind: "block-reminder" })
          .onConflictDoNothing()
          .returning({ id: schema.notificationLog.id });

        if (inserted.length === 0) continue;

        const payload = JSON.stringify({
          title: item.entry.block.title,
          body: item.entry.block.detail || `Starts in ${item.entry.block.notifyLeadMinutes} min.`,
        });

        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth },
            },
            payload,
          );
          sent += 1;
        } catch {
          // Non-fatal: subscription may have expired on the browser side.
        }
      }
    }

    return ok({ sent, checked: subscriptions.length });
  });
}
