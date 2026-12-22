/**
 * ICS calendar export.
 *
 * Handles negative (pre-midnight) and >=1440 (post-midnight) minutes cleanly and supports
 * single-day and multi-day rolling solar-adjusted routine exports.
 */

import { addDays, type CalendarDate, MINUTES_PER_DAY, toISODate, wrapMinute } from "./time";

export type IcsBlock = {
  title: string;
  /** Minutes from local midnight; may be negative or >= 1440. */
  startMinute: number;
  durationMinutes: number;
  description?: string;
  leadMinutes?: number;
};

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function escapeIcs(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

function dateToIcs(date: CalendarDate): string {
  return `${date.year}${pad2(date.month)}${pad2(date.day)}`;
}

function formatDateTime(baseDate: CalendarDate, minute: number): string {
  const dayOffset = Math.floor(minute / MINUTES_PER_DAY);
  const d = dayOffset === 0 ? baseDate : addDays(baseDate, dayOffset);
  const wrapped = Math.round(wrapMinute(minute));
  const h = Math.floor(wrapped / 60) % 24;
  const m = wrapped % 60;
  return `${dateToIcs(d)}T${pad2(h)}${pad2(m)}00`;
}

function renderEvents(date: CalendarDate, blocks: readonly IcsBlock[], timeZone: string): string[] {
  return blocks.map((block, i) => {
    const start = formatDateTime(date, block.startMinute);
    const end = formatDateTime(date, block.startMinute + Math.max(5, block.durationMinutes));
    const uid = `sadhana-${toISODate(date)}-${i}@sadhana.local`;
    const lead = Math.max(0, block.leadMinutes ?? 5);

    return [
      "BEGIN:VEVENT",
      `DTSTART;TZID=${timeZone}:${start}`,
      `DTEND;TZID=${timeZone}:${end}`,
      `SUMMARY:${escapeIcs(block.title)}`,
      block.description ? `DESCRIPTION:${escapeIcs(block.description)}` : "",
      `UID:${uid}`,
      ...(lead > 0
        ? [
            "BEGIN:VALARM",
            `TRIGGER:-PT${lead}M`,
            "ACTION:DISPLAY",
            `DESCRIPTION:${escapeIcs(block.title)} in ${lead} minutes`,
            "END:VALARM",
          ]
        : []),
      "END:VEVENT",
    ]
      .filter(Boolean)
      .join("\r\n");
  });
}

function wrapCalendar(timeZone: string, events: string[]): string {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sadhana//Dinacharya OS//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:Sadhana Routine`,
    `X-WR-TIMEZONE:${timeZone}`,
    ...events,
    "END:VCALENDAR",
  ].join("\r\n");
}

export function generateIcs(
  date: CalendarDate,
  blocks: IcsBlock[],
  timeZone: string,
): string {
  return wrapCalendar(timeZone, renderEvents(date, blocks, timeZone));
}

export function generateMultiDayIcs(
  days: readonly { date: CalendarDate; blocks: readonly IcsBlock[] }[],
  timeZone: string,
): string {
  const events = days.flatMap((d) => renderEvents(d.date, d.blocks, timeZone));
  return wrapCalendar(timeZone, events);
}
