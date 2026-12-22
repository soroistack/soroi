import type { Entry } from "~/features/sync/types";
import type { EntryDraft } from "~/features/timer/actions";
import {
  addDays,
  clockOf,
  dayOf,
  instantAt,
  parseClock,
} from "~/features/clock/clock";

// The entry form works in local days and clock times, like the web's form.
export type Form = {
  description: string;
  projectId: string | null;
  day: string;
  start: string;
  // "" keeps a running timer running.
  end: string;
};

// The entry and its form when the screen opened.
export type Opened = { entry: Entry; form: Form };

export function formOf(entry: Entry): Form {
  return {
    description: entry.description,
    projectId: entry.projectId,
    day: dayOf(entry.startedAt),
    start: clockOf(entry.startedAt),
    end: entry.endedAt ? clockOf(entry.endedAt) : "",
  };
}

/**
 * The entry a form describes, or what is wrong with it. An end before the start means the
 * entry runs past midnight. A time the person did not touch keeps its exact instant: the form shows
 * no seconds, and no second day of a long entry.
 */
export function draftOf(
  form: Form,
  opened: Opened | null,
  now = Date.now(),
): { draft: EntryDraft } | { error: string } {
  const running = opened !== null && !opened.entry.endedAt;
  const sameDay = opened?.form.day === form.day;
  const start = parseClock(form.start);
  if (start === null) return { error: "Write the start like 09:30." };
  const startedAt =
    opened && sameDay && opened.form.start === form.start
      ? opened.entry.startedAt
      : instantAt(form.day, start);
  if (Date.parse(startedAt) > now)
    return { error: "The start is in the future." };
  if (running && !form.end.trim()) {
    return { draft: { ...base(form), startedAt, endedAt: null } };
  }
  const end = parseClock(form.end);
  if (end === null) return { error: "Write the end like 17:00." };
  const before = opened?.entry.endedAt;
  if (
    before &&
    sameDay &&
    opened.form.end === form.end &&
    Date.parse(before) >= Date.parse(startedAt)
  ) {
    return { draft: { ...base(form), startedAt, endedAt: before } };
  }
  const picked = instantAt(end < start ? addDays(form.day, 1) : form.day, end);
  // The minute the timer started in: its seconds count.
  const endedAt = end === start && picked < startedAt ? startedAt : picked;
  if (Date.parse(endedAt) > now) return { error: "The end is in the future." };
  if (Date.parse(endedAt) - Date.parse(startedAt) > 24 * 3600_000) {
    return { error: "An entry on the phone can be at most a day long." };
  }
  return { draft: { ...base(form), startedAt, endedAt } };
}

/** The fields of a draft that differ from the entry. */
export function changesOf(entry: Entry, draft: EntryDraft) {
  const changes: Partial<EntryDraft> = {};
  if (draft.description !== entry.description)
    changes.description = draft.description;
  if (draft.projectId !== entry.projectId) changes.projectId = draft.projectId;
  if (draft.startedAt !== entry.startedAt) changes.startedAt = draft.startedAt;
  if (draft.endedAt !== entry.endedAt) changes.endedAt = draft.endedAt;
  return changes;
}

function base(form: Form) {
  return { description: form.description.trim(), projectId: form.projectId };
}
