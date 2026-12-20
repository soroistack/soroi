// The `plan` of a page: when it happens, the reminder, and whether it is a task. The JSON and the
// clean-up rules are a copy of `@soroi/suite/notes-plan`, which Notes web and Calendar use, and of
// soroi-desktop `apps/soroi-notes/src/plan.rs`. Keep them in step. Times are wall-clock times
// without a time zone; the phone reads them in its own zone.

export type PageWhen = {
  /** "YYYY-MM-DD". */
  date: string;
  /** "HH:MM", or null for the whole day. */
  time: string | null;
  /** The last day of a whole-day page, or the day a timed page ends. */
  endDate: string | null;
  endTime: string | null;
  /** Minutes before the start for the reminder. A whole day counts as a start at 09:00. */
  remind: number | null;
};

export type PagePlan = {
  when: PageWhen | null;
  /** Null for a plain page. A task is open (false) or done (true). */
  done: boolean | null;
};

export const REMIND_CHOICES: { minutes: number | null; label: string }[] = [
  { minutes: null, label: "None" },
  { minutes: 0, label: "At start" },
  { minutes: 10, label: "10 min before" },
  { minutes: 60, label: "1 hour before" },
  { minutes: 24 * 60, label: "1 day before" },
];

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

/** A page without a date and without a task state has no plan at all. */
export function tidyPlan(plan: PagePlan): PagePlan | null {
  const when = plan.when ? tidyWhen(plan.when) : null;
  return when === null && plan.done === null ? null : { when, done: plan.done };
}

/** Reads the plan JSON from the server or the database. Anything else is no plan. */
export function readPlan(value: unknown): PagePlan | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const w = v.when as Record<string, unknown> | null | undefined;
  const text = (x: unknown) => (typeof x === "string" ? x : null);
  const when: PageWhen | null =
    w && typeof w === "object" && typeof w.date === "string"
      ? {
          date: w.date,
          time: text(w.time),
          endDate: text(w.endDate),
          endTime: text(w.endTime),
          remind: typeof w.remind === "number" ? w.remind : null,
        }
      : null;
  const done = typeof v.done === "boolean" ? v.done : null;
  return tidyPlan({ when, done });
}

const pad = (n: number) => String(n).padStart(2, "0");

export function dayKey(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function clockKey(date: Date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** The day and time as a local Date. */
export function localDate(day: string, clock: string | null = null) {
  const [y, m, d] = day.split("-").map(Number);
  const [h, min] = (clock ?? "00:00").split(":").map(Number);
  return new Date(y!, m! - 1, d!, h, min);
}

/** When the reminder goes off, or null for none. */
export function reminderAt(when: PageWhen | null) {
  if (!when || when.remind === null) return null;
  const start = localDate(when.date, when.time ?? "09:00");
  return new Date(start.getTime() - when.remind * 60_000);
}

function dayLabel(day: string, now: Date) {
  const date = localDate(day);
  const today = localDate(dayKey(now));
  const diff = Math.round((date.getTime() - today.getTime()) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return date.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

/** "Today, 09:30", "Fri 5 Dec", "Fri 5 Dec, 09:30-10:30", "5 Dec - 7 Dec". */
export function whenLabel(when: PageWhen, now = new Date()) {
  const start = `${dayLabel(when.date, now)}${when.time ? `, ${when.time}` : ""}`;
  if (!when.endDate) return start;
  if (when.endDate === when.date) return `${start}-${when.endTime}`;
  return `${start} - ${dayLabel(when.endDate, now)}${when.endTime ? `, ${when.endTime}` : ""}`;
}

/**
 * A task ticked off moves to the day it was ticked, so Calendar shows it there and not on its old
 * due day. A task whose days include today keeps them. The time stays; an end on another day goes.
 */
export function tickedWhen(when: PageWhen | null, today: string): PageWhen {
  if (when && when.date <= today && (when.endDate ?? when.date) >= today)
    return when;
  const sameDay = !when?.endDate || when.endDate === when.date;
  return {
    date: today,
    time: when?.time ?? null,
    endDate: null,
    endTime: sameDay ? (when?.endTime ?? null) : null,
    remind: when?.remind ?? null,
  };
}

/** The plan is over: its last day is before today. */
export function isPast(when: PageWhen, now = new Date()) {
  return (when.endDate ?? when.date) < dayKey(now);
}
