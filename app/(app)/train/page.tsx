/**
 * Train  --  the training view.
 *
 * Server-rendered: looks up what sessions today's track schedules, reads the last
 * performance of each movement for the overload suggestion, and hands the whole plan
 * down as props. The logger itself is a client component.
 */

import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { sessionsForTrack } from "@/data/exercises";
import { renderSettings } from "@/lib/settings";
import { calendarDateInZone, toISODate } from "@/lib/time";
import {
  sessionsOnDate,
  weekInCycle,
  describeWeek,
  isDeloadWeek,
  describeSuggestion,
} from "@/lib/training";
import { WorkoutLogger } from "@/components/train/workout-logger";
import { planSession, workoutsOn } from "@/lib/workouts";

export const metadata = {
  title: "Train",
  description: "Today's training session, logged with load suggestions.",
};

export default async function TrainPage() {
  const settings = await renderSettings();
  const now = new Date();
  const today = calendarDateInZone(now, settings.timeZone);
  const todayISO = toISODate(today);

  const week = weekInCycle(
    settings.trackStartedOn ? { year: Number(settings.trackStartedOn.slice(0, 4)), month: Number(settings.trackStartedOn.slice(5, 7)), day: Number(settings.trackStartedOn.slice(8, 10)) } : null,
    today,
  );
  const weekLabel = describeWeek(week);
  const deload = isDeloadWeek(week);

  const todaySessions = sessionsOnDate(today, settings.activeTrack);

  const [sessionPlans, loggedToday] = await Promise.all([
    Promise.all(
      todaySessions.map(async (session) => ({
        session,
        exercises: await planSession(session, { isDeload: deload, before: todayISO }),
      })),
    ),
    workoutsOn(todayISO),
  ]);

  const allSessions = sessionsForTrack(settings.activeTrack);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-text-1">Train</h1>
        <p className="nums mt-1 text-sm text-text-3">
          {settings.activeTrack === "gentle" ? "Gentle track" : "Hardcore track"}
          {weekLabel ? ` · ${weekLabel}` : ""}
        </p>
      </header>

      {deload && (
        <div className="card border-warn/30 bg-warn/5 p-4">
          <p className="text-sm font-medium text-warn">Deload week</p>
          <p className="mt-1 text-sm text-text-2">
            Same weights, fewer sets. Volume comes down so recovery can catch up.
          </p>
        </div>
      )}

      {todaySessions.length === 0 ? (
        <Card className="p-6">
          <p className="text-text-2">No session scheduled for today on this track.</p>
          <p className="mt-2 text-sm text-text-3">
            Check the timeline, or pick a session from below.
          </p>
        </Card>
      ) : (
        sessionPlans.map(({ session, exercises }) => (
          <Card key={session.slug} className="overflow-hidden">
            <div className="border-b border-line p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-text-1">{session.name}</h2>
                  <p className="mt-1 text-sm text-text-3">{session.tagline}</p>
                </div>
                <Badge tone="accent">{session.durationMinutes} min</Badge>
              </div>
            </div>

            <div className="border-b border-line bg-surface-2/50 px-4 py-3">
              <p className="text-sm font-medium text-text-1">
                Fuel: {session.fuel.headline}
              </p>
              <p className="mt-1 text-xs text-text-3">{session.fuel.why.slice(0, 140)}...</p>
            </div>

            {session.cautions.length > 0 && (
              <div className="border-b border-line px-4 py-3">
                {session.cautions.map((caution, i) => (
                  <p key={i} className="text-xs text-warn">
                    Caution: {caution}
                  </p>
                ))}
              </div>
            )}

            <div className="divide-y divide-line">
              {exercises.map(({ exercise, suggestion, last }) => (
                <div key={exercise.slug} className="px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="font-medium text-text-1">{exercise.name}</h3>
                      <p className="mt-0.5 text-xs text-text-3">{exercise.target}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-medium text-accent">
                        {describeSuggestion(suggestion)}
                      </p>
                      <p className="nums text-xs text-text-3">
                        {exercise.sets} x {exercise.prescription.split("×")[1]?.trim() ?? exercise.prescription}
                      </p>
                    </div>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-text-3">
                    Cue: {exercise.cue}
                  </p>

                  <p className="mt-1.5 text-xs text-text-3">
                    {suggestion.reason}
                  </p>

                  {last && (
                    <p className="nums mt-1 text-xs text-text-3/70">
                      Last: {last.date} · {last.sets.filter((s) => !s.isWarmup && s.completed).length} working sets
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="border-t border-line p-4 bg-surface-2/20">
              <WorkoutLogger
                date={todayISO}
                track={settings.activeTrack}
                sessionSlug={session.slug}
                sessionName={session.name}
                weekInCycle={week}
                isDeload={deload}
                exercises={exercises.map(({ exercise, suggestion }) => ({
                  slug: exercise.slug,
                  name: exercise.name,
                  target: exercise.target,
                  sets: deload ? Math.max(1, Math.round(exercise.sets * 0.6)) : exercise.sets,
                  measure: exercise.measure,
                  prescription: exercise.prescription,
                  suggestedWeight:
                    suggestion.kind === "increase" ||
                    suggestion.kind === "hold" ||
                    suggestion.kind === "deload"
                      ? suggestion.weightKg
                      : null,
                }))}
              />
            </div>
          </Card>
        ))
      )}

      {loggedToday.length > 0 && (
        <Card padded>
          <h2 className="text-sm font-semibold text-text-1 mb-2">Logged today</h2>
          <div className="space-y-2">
            {loggedToday.map((w) => (
              <div key={w.id} className="flex items-center justify-between text-xs border-t border-line pt-2 first:border-t-0 first:pt-0">
                <span className="font-medium text-text-1">{w.sessionName}</span>
                <span className="nums text-text-3">
                  {w.sets.filter((s) => s.completed).length} completed sets
                  {w.fasted ? " · fasted" : ""}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* All sessions in this track */}
      <div>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-text-3">
          All sessions · {settings.activeTrack}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {allSessions.map((session) => {
            const isToday = todaySessions.some((s) => s.slug === session.slug);
            return (
              <Card
                key={session.slug}
                className={`p-4 ${isToday ? "border-accent/30 bg-accent/5" : ""}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-medium text-text-1">{session.name}</h3>
                    <p className="mt-0.5 text-xs text-text-3">{session.tagline}</p>
                  </div>
                  {isToday && <Badge tone="accent">Today</Badge>}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {session.exercises.map((ex) => (
                    <span
                      key={ex.slug}
                      className="rounded-md bg-surface-2 px-2 py-0.5 text-xs text-text-3"
                    >
                      {ex.name}
                    </span>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
