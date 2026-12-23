// The `plan` of a Soroi Notes page: when it happens and whether it is a task. Notes stores it,
// Calendar shows and changes it, and the desktop Notes app (soroi-desktop apps/soroi-notes/src/plan.rs)
// uses the same JSON. Times are wall-clock times without a time zone.

export type NotesWhen = {
  // "YYYY-MM-DD".
  date: string;
  // "HH:MM", or null for the whole day.
  time: string | null;
  // The last day of a whole-day page, or the day a timed page ends.
  endDate: string | null;
  endTime: string | null;
  // Minutes before the start for the desktop notification. The web keeps the value as it is.
  remind: number | null;
};

export type NotesPlan = {
  when: NotesWhen | null;
  // Null for a plain page. A task is open (false) or done (true).
  done: boolean | null;
};

// The same clean-up as the desktop app: an end before the start, or an end time without a start time, goes.
export function tidyWhen(when: NotesWhen): NotesWhen {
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
export function tidyPlan(plan: NotesPlan): NotesPlan | null {
  const when = plan.when ? tidyWhen(plan.when) : null;
  return when === null && plan.done === null ? null : { when, done: plan.done };
}

// A task ticked off moves to the day it was ticked, so Calendar shows it there and not on its old
// due day. A task whose days include today keeps them. The time stays; an end on another day goes.
export function tickedWhen(when: NotesWhen | null, today: string): NotesWhen {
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

// An open task with no edit and no due date for this many days moves to the backlog: Notes hides
// it from the task list and Calendar stops showing it on today. Each person can change it in Notes
// (`notes.task_setting.backlog_days`, 0 = never).
export const DEFAULT_BACKLOG_DAYS = 30;
