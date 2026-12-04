import { z } from "zod/v4";

// Checks for the plan JSON from the app and the MCP. The type and the clean-up rules live in
// @soroi/suite/notes-plan, so Calendar changes plans by the same rules.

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

export { tidyPlan, tidyWhen } from "@soroi/suite/notes-plan";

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
