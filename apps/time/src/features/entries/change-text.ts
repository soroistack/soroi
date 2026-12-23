import type { EntrySnapshot } from "~/features/entries/server/schema";
import { formatDay, localDate, localTime } from "~/features/clock/zone";

type Change = {
  kind: "created" | "updated" | "deleted";
  before: EntrySnapshot | null;
  after: EntrySnapshot | null;
};

function when(iso: string, timeZone: string, withDay: boolean) {
  const at = new Date(iso);
  const time = localTime(at, timeZone);
  return withDay ? `${formatDay(localDate(at, timeZone))} ${time}` : time;
}

// What one change did, in short lines for people: "End 18:00 → 09:00".
export function describeChange(
  change: Change,
  timeZone: string,
  projectName: (id: string | null) => string,
) {
  const { before, after } = change;
  if (change.kind === "created" && after) {
    const end = after.endedAt ? when(after.endedAt, timeZone, false) : null;
    return [
      end
        ? `Added ${when(after.startedAt, timeZone, true)} to ${end}`
        : `Started the timer at ${when(after.startedAt, timeZone, true)}`,
    ];
  }
  if (change.kind === "deleted" || !before || !after) {
    return ["Deleted the entry"];
  }
  const lines: string[] = [];
  const otherDay =
    localDate(new Date(before.startedAt), timeZone) !==
    localDate(new Date(after.startedAt), timeZone);
  if (before.startedAt !== after.startedAt) {
    lines.push(
      `Start ${when(before.startedAt, timeZone, otherDay)} → ${when(after.startedAt, timeZone, otherDay)}`,
    );
  }
  if (before.endedAt !== after.endedAt) {
    lines.push(
      before.endedAt && after.endedAt
        ? `End ${when(before.endedAt, timeZone, otherDay)} → ${when(after.endedAt, timeZone, otherDay)}`
        : after.endedAt
          ? `Stopped at ${when(after.endedAt, timeZone, false)}`
          : "Started again",
    );
  }
  if (before.projectId !== after.projectId) {
    lines.push(
      `Project ${projectName(before.projectId)} → ${projectName(after.projectId)}`,
    );
  }
  if (before.description !== after.description) {
    lines.push(
      `Description "${before.description || "empty"}" → "${after.description || "empty"}"`,
    );
  }
  return lines.length ? lines : ["Saved without changes"];
}
