// The `plan` of a Soroi Notes page. Same JSON as the desktop Notes app (soroi-desktop
// apps/soroi-notes/src/plan.rs). Times are wall-clock times without a time zone.
export type NotesWhen = {
  date: string;
  // "HH:MM", or null for the whole day.
  time: string | null;
  // The last day, inclusive.
  endDate: string | null;
  endTime: string | null;
  remind: number | null;
};

export type NotesTask = {
  pageId: string;
  title: string;
  when: NotesWhen;
  // Null for a dated page that is not a task.
  done: boolean | null;
};
