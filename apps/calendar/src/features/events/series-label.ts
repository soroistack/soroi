import type { Repeat } from "~/features/events/repeat";
import type { DayKey } from "~/features/views/days";
import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { daysBetween, keyIn, keyOfUtc } from "~/features/views/days";
import { clock, dayLabel } from "~/features/views/format";

type SeriesTimes = {
  allDay: boolean;
  repeat: Repeat;
  repeatUntil: string | null;
  seriesStart: Date;
  seriesEnd: Date;
};

// "Every Tuesday, 15:00–16:00", "Every month on the 31st" or "Every year on 5 December, until 1 Jan 2030".
export function ruleLabel(series: SeriesTimes, timeZone: string) {
  const zone = series.allDay ? "UTC" : timeZone;
  const start = new TZDate(series.seriesStart, zone);
  const rule = {
    none: "Once",
    daily: "Every day",
    weekly: `Every ${format(start, "EEEE")}`,
    monthly: `Every month on the ${format(start, "do")}`,
    yearly: `Every year on ${format(start, "d MMMM")}`,
  }[series.repeat];
  const time = series.allDay
    ? ""
    : `, ${clock(series.seriesStart, timeZone)}–${clock(series.seriesEnd, timeZone)}`;
  const until = series.repeatUntil
    ? `, until ${dayLabel(series.repeatUntil, "d MMM yyyy")}`
    : "";
  return `${rule}${time}${until}`;
}

// "Today", "Tomorrow, 09:30" or "Sat 5 Dec · in 12 days".
export function nextLabel(
  next: Date,
  allDay: boolean,
  timeZone: string,
  today: DayKey,
) {
  const day = allDay ? keyOfUtc(next) : keyIn(next, timeZone);
  const away = daysBetween(today, day);
  const time = allDay ? "" : `, ${clock(next, timeZone)}`;
  if (away === 0) return `Today${time}`;
  if (away === 1) return `Tomorrow${time}`;
  const pattern =
    day.slice(0, 4) === today.slice(0, 4) ? "EEE d MMM" : "EEE d MMM yyyy";
  return `${dayLabel(day, pattern)}${time} · in ${away} days`;
}

// "5 December, turns 34", or only the day when the birth year is not known.
export function birthdayLabel(birthStart: Date, age: number | null) {
  const day = format(new TZDate(birthStart, "UTC"), "d MMMM");
  return age ? `${day}, turns ${age}` : day;
}
