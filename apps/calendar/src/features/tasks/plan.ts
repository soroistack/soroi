import type { NotesWhen } from "@soroi/suite/notes-plan";

export type { NotesWhen } from "@soroi/suite/notes-plan";

// A Soroi Notes page with a date, as Calendar shows it.
export type NotesTask = {
  pageId: string;
  title: string;
  when: NotesWhen;
  // Null for a dated page that is not a task.
  done: boolean | null;
  // Set on an open task moved to today because its due day has passed: the real due day.
  lateSince?: string;
  // Set on an open task without a date, shown on today.
  undated?: true;
};

// What the new task dialog edits. The time is empty for a task on the whole day.
export type TaskDraft = {
  title: string;
  date: string;
  time: string;
};
