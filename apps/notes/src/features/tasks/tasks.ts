import type { PagePlan } from "~/features/pages/plan";

// A task is a page whose plan has a done state. Its date is the due date.

type Row = {
  id: string;
  title: string;
  plan: PagePlan | null;
  createdAt: Date;
  updatedAt: Date;
};

export type TaskGroupId = "late" | "today" | "upcoming" | "none";

export const TASK_GROUPS: { id: TaskGroupId; title: string }[] = [
  { id: "late", title: "Overdue" },
  { id: "today", title: "Today" },
  { id: "upcoming", title: "Upcoming" },
  { id: "none", title: "No due date" },
];

export const isTask = (plan: PagePlan | null) =>
  plan?.done === true || plan?.done === false;

export const isOpenTask = (plan: PagePlan | null) => plan?.done === false;

export function taskGroup(plan: PagePlan | null, today: string): TaskGroupId {
  const date = plan?.when?.date;
  if (!date) return "none";
  if (date < today) return "late";
  return date === today ? "today" : "upcoming";
}

// Soonest due first, whole-day tasks before timed ones on the same day. Tasks without a date come
// last, the newest on top, so a quick note shows where it was typed.
function compareOpen(a: Row, b: Row) {
  const aDate = a.plan?.when?.date;
  const bDate = b.plan?.when?.date;
  if (aDate && bDate) {
    if (aDate !== bDate) return aDate < bDate ? -1 : 1;
    const aTime = a.plan?.when?.time ?? "";
    const bTime = b.plan?.when?.time ?? "";
    if (aTime !== bTime) return aTime < bTime ? -1 : 1;
    return a.createdAt.getTime() - b.createdAt.getTime();
  }
  if (aDate) return -1;
  if (bDate) return 1;
  return b.createdAt.getTime() - a.createdAt.getTime();
}

export function openTasks<T extends Row>(rows: T[]) {
  return rows.filter((row) => isOpenTask(row.plan)).sort(compareOpen);
}

// The last tasks checked off, so a wrong tick is easy to undo.
export function recentlyDone<T extends Row>(rows: T[], limit = 10) {
  return rows
    .filter((row) => row.plan?.done === true)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, limit);
}

export { DEFAULT_BACKLOG_DAYS } from "@soroi/suite/notes-plan";

// 0 means never.
export const BACKLOG_DAY_CHOICES = [7, 14, 30, 60, 90, 0];

/**
 * An open task goes to the backlog when nothing happened to it for `days` days: no edit, and no
 * due date in that time. A due date that has not passed yet keeps it in the list. Editing,
 * ticking or "Back to tasks" brings it back, because they change `updatedAt`.
 */
export function inBacklog(
  row: Pick<Row, "plan" | "updatedAt">,
  today: string,
  timeZone: string,
  days: number,
) {
  if (days <= 0 || row.plan?.done !== false) return false;
  const edited = todayIn(timeZone, row.updatedAt);
  const due = row.plan.when?.endDate ?? row.plan.when?.date ?? "";
  const lastActive = due > edited ? due : edited;
  return lastActive <= addDays(today, -days);
}

export function backlogRule(days: number) {
  if (days <= 0) return "Tasks never move to the backlog.";
  return `Open tasks with no edit and no due date for ${days} days move here.`;
}

export function addDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function todayIn(timeZone: string, now = new Date()) {
  // The en-CA format is YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

const shortDay = (date: string) =>
  new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));

export function dueLabel(date: string, today: string) {
  if (date === today) return "Today";
  if (date === addDays(today, 1)) return "Tomorrow";
  if (date === addDays(today, -1)) return "Yesterday";
  return shortDay(date);
}

const WEEKDAYS = [
  ["monday", "mon"],
  ["tuesday", "tue", "tues"],
  ["wednesday", "wed"],
  ["thursday", "thu", "thur", "thurs"],
  ["friday", "fri"],
  ["saturday", "sat"],
  ["sunday", "sun"],
];

// The day a trailing word names, counted from today. Estonian words too, for dictation.
function dayOfWord(word: string, today: string): string | null {
  if (["today", "tonight", "täna", "tana"].includes(word)) return today;
  if (["tomorrow", "tmrw", "homme"].includes(word)) return addDays(today, 1);
  if (["ülehomme", "ulehomme"].includes(word)) return addDays(today, 2);
  const weekday = WEEKDAYS.findIndex((names) => names.includes(word));
  if (weekday === -1) return null;
  const todayWeekday = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(today, (weekday - todayWeekday + 7) % 7);
}

/**
 * Reads a due date from the end of a quick task: "Pay invoice tomorrow", "Call Mari on friday",
 * "Renew passport in 10 days". The date words leave the title. Without them the task has no date.
 */
export function parseQuickTask(
  text: string,
  today: string,
): { title: string; date: string | null } {
  const title = text.trim().replace(/\s+/g, " ");
  const inDays = /^(.*\S)\s+in\s+(\d{1,3})\s+days?$/i.exec(title);
  if (inDays) {
    return { title: inDays[1]!, date: addDays(today, Number(inDays[2])) };
  }
  const match = /^(.*\S)\s+(\S+)$/.exec(title);
  if (!match) return { title, date: null };
  const date = dayOfWord(match[2]!.toLowerCase().replace(/[.,!]$/, ""), today);
  if (!date) return { title, date: null };
  const rest = match[1]!.replace(/\s+(on|by|due)$/i, "");
  return { title: rest, date };
}
