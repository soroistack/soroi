/** ISO weekday: 1 is Monday, 7 is Sunday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type Alarm = {
  /** A UUID. AlarmKit on iOS takes only UUIDs. */
  id: string;
  hour: number;
  minute: number;
  /** No days means the alarm rings once and then turns off. */
  days: Weekday[];
  label: string;
  sound: string;
  /** 0 hides the snooze button. */
  snoozeMinutes: number;
  enabled: boolean;
};

export const WEEK: readonly (readonly [Weekday, string, string])[] = [
  [1, "Mo", "Monday"],
  [2, "Tu", "Tuesday"],
  [3, "We", "Wednesday"],
  [4, "Th", "Thursday"],
  [5, "Fr", "Friday"],
  [6, "Sa", "Saturday"],
  [7, "Su", "Sunday"],
];

export const SNOOZE_OPTIONS = [0, 5, 9, 15] as const;

export function newAlarm(id: string, now: Date): Omit<Alarm, "enabled"> {
  // The next full hour, as a first guess the person moves from.
  return {
    id,
    hour: (now.getHours() + 1) % 24,
    minute: 0,
    days: [],
    label: "",
    sound: "default",
    snoozeMinutes: 9,
  };
}

export function isoWeekday(date: Date): Weekday {
  return (((date.getDay() + 6) % 7) + 1) as Weekday;
}

/** The next time the alarm rings after `now`, in the phone's time zone. */
export function nextRing(
  alarm: Pick<Alarm, "hour" | "minute" | "days">,
  now: Date,
): Date {
  for (let offset = 0; offset <= 7; offset++) {
    const candidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset,
      alarm.hour,
      alarm.minute,
    );
    if (candidate <= now) continue;
    if (alarm.days.length === 0 || alarm.days.includes(isoWeekday(candidate)))
      return candidate;
  }
  return new Date(now.getTime() + 7 * 86_400_000);
}

export function formatTime(hour: number, minute: number) {
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function repeatLabel(days: readonly Weekday[]) {
  const set = new Set(days);
  if (set.size === 0) return "Once";
  if (set.size === 7) return "Every day";
  if (set.size === 5 && [1, 2, 3, 4, 5].every((d) => set.has(d as Weekday)))
    return "Weekdays";
  if (set.size === 2 && set.has(6) && set.has(7)) return "Weekends";
  return WEEK.filter(([day]) => set.has(day))
    .map(([, short]) => short)
    .join(", ");
}

/** "in 7 h 5 min", "in 45 min", "in 2 days". Rounds up, so it never says "in 0 min". */
export function untilLabel(ring: Date, now: Date) {
  const minutes = Math.max(
    1,
    Math.ceil((ring.getTime() - now.getTime()) / 60_000),
  );
  if (minutes < 60) return `in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const rest = minutes % 60;
    return rest === 0 ? `in ${hours} h` : `in ${hours} h ${rest} min`;
  }
  const days = Math.round(hours / 24);
  return days === 1 ? "in 1 day" : `in ${days} days`;
}

/** The enabled alarm that rings first, with its time. */
export function firstRing(alarms: readonly Alarm[], now: Date) {
  let first: { alarm: Alarm; at: Date } | null = null;
  for (const alarm of alarms) {
    if (!alarm.enabled) continue;
    const at = nextRing(alarm, now);
    if (!first || at < first.at) first = { alarm, at };
  }
  return first;
}

export function sortAlarms(alarms: readonly Alarm[]) {
  return [...alarms].sort(
    (a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute),
  );
}
