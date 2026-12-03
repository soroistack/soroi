import { z } from "zod/v4";

// When a page happens, and whether it is a task. The same JSON as the desktop Notes app
// (soroi-desktop apps/soroi-notes/src/plan.rs). Soroi Calendar reads it to show the page on its day.
// Times are wall-clock times without a time zone.

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2026-12-04.");
const clock = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 09:30.");

export const whenSchema = z.object({
  date: day,
  // Null for the whole day.
  time: clock.nullable(),
  // The last day of a whole-day page, or the day a timed page ends.
  endDate: day.nullable(),
  endTime: clock.nullable(),
  // Minutes before the start for the desktop notification. The web keeps the value as it is.
  remind: z.number().int().min(0).max(40_320).nullable(),
});

export const planSchema = z.object({
  when: whenSchema.nullable(),
  // Null for a plain page. A task is open (false) or done (true).
  done: z.boolean().nullable(),
});

export type PageWhen = z.infer<typeof whenSchema>;
export type PagePlan = z.infer<typeof planSchema>;

// The same clean-up as the desktop app: an end before the start, or an end time without a start time, goes.
export function tidyWhen(when: PageWhen): PageWhen {
  const time = when.time;
  let endDate = when.endDate;
  let endTime = time ? when.endTime : null;
  if (endTime && !endDate) endDate = when.date;
  if (endDate && endDate < when.date) {
    endDate = null;
    endTime = null;
  }
  if (endDate === when.date && time && endTime && endTime <= time)
    endTime = null;
  if (time && endDate && !endTime) endDate = null;
  if (!time && endDate === when.date) endDate = null;
  return { ...when, endDate, endTime };
}

// A page without a date and without a task state has no plan at all.
export function tidyPlan(plan: PagePlan): PagePlan | null {
  const when = plan.when ? tidyWhen(plan.when) : null;
  return when === null && plan.done === null ? null : { when, done: plan.done };
}

const dayLabel = (date: string) =>
  new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));

export function whenLabel(when: PageWhen) {
  const start = `${dayLabel(when.date)}${when.time ? `, ${when.time}` : ""}`;
  if (!when.endDate) return start;
  if (when.endDate === when.date) return `${start}–${when.endTime}`;
  return `${start} – ${dayLabel(when.endDate)}${when.endTime ? `, ${when.endTime}` : ""}`;
}
