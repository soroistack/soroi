import type { BackupType } from "~/features/databases/databases";

export interface TimelineBackup {
  label: string;
  type: BackupType;
  startedAt: string;
  stoppedAt: string;
  error: boolean;
}

export interface RecoverableWindow {
  earliest: string;
  latest: string;
}

export interface TimelineSpan {
  start: number;
  end: number;
}

// A restore point: a moment inside the window, or one backup.
export type RestorePoint =
  | { kind: "time"; time: number }
  | { kind: "backup"; label: string };

const DAY = 86_400_000;

export function clampToWindow(time: number, window: RecoverableWindow) {
  const earliest = Date.parse(window.earliest);
  const latest = Date.parse(window.latest);
  return Math.min(latest, Math.max(earliest, time));
}

// The backup a point-in-time restore starts from: the newest good one that ended at or before the time.
export function backupForTime<T extends TimelineBackup>(
  backups: readonly T[],
  time: number,
): T | null {
  let found: T | null = null;
  for (const backup of backups) {
    if (backup.error) continue;
    const stopped = Date.parse(backup.stoppedAt);
    if (stopped > time) continue;
    if (!found || stopped > Date.parse(found.stoppedAt)) found = backup;
  }
  return found;
}

// The stretch the bar draws: every backup and the whole recoverable window.
export function timelineSpan(
  backups: readonly TimelineBackup[],
  window: RecoverableWindow | null,
): TimelineSpan | null {
  const times = backups.flatMap((backup) => [
    Date.parse(backup.startedAt),
    Date.parse(backup.stoppedAt),
  ]);
  if (window)
    times.push(Date.parse(window.earliest), Date.parse(window.latest));
  if (times.length === 0) return null;
  const start = Math.min(...times);
  const end = Math.max(...times);
  // One point alone still gets a visible bar.
  return end > start
    ? { start, end }
    : { start: start - DAY / 2, end: end + DAY / 2 };
}

export function fractionOf(time: number, span: TimelineSpan) {
  return Math.min(
    1,
    Math.max(0, (time - span.start) / (span.end - span.start)),
  );
}

export function timeAtFraction(fraction: number, span: TimelineSpan) {
  const clamped = Math.min(1, Math.max(0, fraction));
  return Math.round(span.start + clamped * (span.end - span.start));
}

// Midnight UTC ticks inside the span. Long spans skip days so labels stay apart.
export function dayTicks(span: TimelineSpan, maxTicks = 8) {
  const first = Math.ceil(span.start / DAY) * DAY;
  const days = Math.max(0, Math.floor((span.end - first) / DAY) + 1);
  const step = Math.max(1, Math.ceil(days / maxTicks));
  const ticks: number[] = [];
  for (let time = first; time <= span.end; time += step * DAY) ticks.push(time);
  return ticks;
}

// The restore operation takes either a time or a backup label, never both.
export function restoreTargetOf(point: RestorePoint) {
  return point.kind === "time"
    ? { targetTime: new Date(point.time).toISOString() }
    : { backupLabel: point.label };
}

const MAX_NAME_LENGTH = 40;

// "main-restore", then "main-restore-2" and so on, within the 40-character name limit.
export function restoreNameFor(name: string, taken: readonly string[]) {
  const used = new Set(taken);
  for (let index = 1; ; index += 1) {
    const suffix = index === 1 ? "-restore" : `-restore-${index}`;
    const base = name
      .slice(0, MAX_NAME_LENGTH - suffix.length)
      .replace(/-+$/, "");
    const candidate = `${base}${suffix}`;
    if (!used.has(candidate)) return candidate;
  }
}

const momentFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC",
});

const dayFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

// "Oct 28, 14:05 UTC". The app clock shows UTC too.
export function formatMoment(time: number | string | Date) {
  return `${momentFormat.format(new Date(time))} UTC`;
}

export function formatDay(time: number) {
  return dayFormat.format(new Date(time));
}
