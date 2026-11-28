export const STOCK_HISTORY_DAYS = 7;

const MINUTE = 60_000;
const DAY = 86_400_000;
const WINDOW_MS = STOCK_HISTORY_DAYS * DAY;
const MIN_LABELLED_DAY = 0.4 * DAY;

export interface StockSpell {
  startedAt: Date;
  endedAt: Date | null;
}

export interface StockHistory {
  trackedSince: Date | null;
  availableNow: boolean;
  lastSeenAt: Date | null;
  spells: StockSpell[];
}

// A stretch of the bar, as fractions 0..1 of the window.
export interface TimelineSegment {
  start: number;
  end: number;
}

function windowStartOf(now: Date) {
  return now.getTime() - WINDOW_MS;
}

function fraction(time: number, now: Date) {
  return Math.min(1, Math.max(0, (time - windowStartOf(now)) / WINDOW_MS));
}

function clippedMs(spell: StockSpell, now: Date) {
  const start = Math.max(spell.startedAt.getTime(), windowStartOf(now));
  const end = Math.min((spell.endedAt ?? now).getTime(), now.getTime());
  return Math.max(0, end - start);
}

// A 2-minute spell is a hair on a 7-day bar, so each segment is at least `minWidth` wide.
export function timelineSegments(
  spells: readonly StockSpell[],
  now: Date,
  minWidth = 0.002,
): TimelineSegment[] {
  return spells
    .filter((spell) => clippedMs(spell, now) > 0)
    .map((spell) => {
      const start = fraction(spell.startedAt.getTime(), now);
      const end = fraction((spell.endedAt ?? now).getTime(), now);
      if (end - start >= minWidth) return { start, end };
      const widened = Math.min(1, start + minWidth);
      return { start: widened - minWidth, end: widened };
    })
    .sort((a, b) => a.start - b.start);
}

export function untrackedFraction(trackedSince: Date | null, now: Date) {
  if (!trackedSince) return 1;
  return fraction(trackedSince.getTime(), now);
}

export function stockHistorySummary(spells: readonly StockSpell[], now: Date) {
  const inWindow = spells.filter((spell) => clippedMs(spell, now) > 0);
  const totalMs = inWindow.reduce(
    (sum, spell) => sum + clippedMs(spell, now),
    0,
  );
  const last = inWindow.reduce<StockSpell | null>(
    (newest, spell) =>
      !newest || spell.startedAt > newest.startedAt ? spell : newest,
    null,
  );
  return {
    count: inWindow.length,
    minutesInStock: Math.round(totalMs / MINUTE),
    last,
  };
}

// UTC midnights inside the window, for tick lines.
export function midnightFractions(now: Date) {
  const start = windowStartOf(now);
  const fractions: number[] = [];
  for (
    let time = Math.ceil(start / DAY) * DAY;
    time < now.getTime();
    time += DAY
  )
    fractions.push(fraction(time, now));
  return fractions;
}

// A weekday label in the middle of each UTC day on the bar.
// Short edge days get none, so labels never overlap or run off the bar.
export function dayLabels(now: Date) {
  const start = windowStartOf(now);
  const labels: { at: number; label: string }[] = [];
  for (
    let day = Math.floor(start / DAY) * DAY;
    day < now.getTime();
    day += DAY
  ) {
    const from = Math.max(day, start);
    const to = Math.min(day + DAY, now.getTime());
    if (to - from < MIN_LABELLED_DAY) continue;
    labels.push({
      at: (fraction(from, now) + fraction(to, now)) / 2,
      label: new Date(day).toLocaleDateString("en-GB", {
        weekday: "short",
        timeZone: "UTC",
      }),
    });
  }
  return labels;
}

export function formatMinutes(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const rest = minutes % 60;
  if (days > 0) return hours > 0 ? `${days} d ${hours} h` : `${days} d`;
  return rest > 0 ? `${hours} h ${rest} min` : `${hours} h`;
}

function formatDay(time: Date) {
  return time.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function formatTime(time: Date) {
  return time.toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  });
}

function sameUtcDay(a: Date, b: Date) {
  return Math.floor(a.getTime() / DAY) === Math.floor(b.getTime() / DAY);
}

// "20 Nov 13:01–13:11 · 10 min", or "since 13:01 · in stock now" for the open spell.
export function spellLabel(spell: StockSpell, now: Date) {
  const start = spell.startedAt;
  if (!spell.endedAt) {
    const since = sameUtcDay(start, now)
      ? formatTime(start)
      : `${formatDay(start)} ${formatTime(start)}`;
    return `since ${since} · in stock now`;
  }
  const end = spell.endedAt;
  const endText = sameUtcDay(start, end)
    ? formatTime(end)
    : `${formatDay(end)} ${formatTime(end)}`;
  const minutes = Math.round((end.getTime() - start.getTime()) / MINUTE);
  return `${formatDay(start)} ${formatTime(start)}–${endText} · ${formatMinutes(minutes)}`;
}

function times(count: number) {
  if (count === 1) return "once";
  if (count === 2) return "twice";
  return `${count} times`;
}

export function stockHistoryLine(history: StockHistory, now: Date) {
  const { trackedSince } = history;
  if (!trackedSince) return "No stock history yet.";
  const tracking =
    trackedSince.getTime() > windowStartOf(now)
      ? ` Tracking since ${formatDay(trackedSince)}.`
      : "";
  const summary = stockHistorySummary(history.spells, now);
  if (summary.last) {
    return `In stock ${times(summary.count)} in the last ${STOCK_HISTORY_DAYS} days, ${formatMinutes(summary.minutesInStock)} in total. Last: ${spellLabel(summary.last, now)}.${tracking}`;
  }
  if (history.lastSeenAt) {
    return `Not in stock in the last ${STOCK_HISTORY_DAYS} days. Last seen ${formatDay(history.lastSeenAt)}.${tracking}`;
  }
  return `Not seen in stock since ${formatDay(trackedSince)}.`;
}
