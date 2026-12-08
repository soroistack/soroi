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

export function formOf(entry: {
  description: string;
  projectId: string | null;
  startedAt: string;
  endedAt: string | null;
}): Form {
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
 * entry runs past midnight.
 */
export function draftOf(
  form: Form,
  running: boolean,
  now = Date.now(),
): { draft: EntryDraft } | { error: string } {
  const start = parseClock(form.start);
  if (start === null) return { error: "Write the start like 09:30." };
  const startedAt = instantAt(form.day, start);
  if (Date.parse(startedAt) > now)
    return { error: "The start is in the future." };
  if (running && !form.end.trim()) {
    return { draft: { ...base(form), startedAt, endedAt: null } };
  }
  const end = parseClock(form.end);
  if (end === null) return { error: "Write the end like 17:00." };
  const endedAt = instantAt(end < start ? addDays(form.day, 1) : form.day, end);
  if (Date.parse(endedAt) > now) return { error: "The end is in the future." };
  if (Date.parse(endedAt) - Date.parse(startedAt) > 24 * 3600_000) {
    return { error: "An entry on the phone can be at most a day long." };
  }
  return { draft: { ...base(form), startedAt, endedAt } };
}

function base(form: Form) {
  return { description: form.description.trim(), projectId: form.projectId };
}
