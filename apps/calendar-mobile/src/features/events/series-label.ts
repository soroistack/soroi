import type { Repeat } from "~/features/events/repeat";
import type { DayKey } from "~/features/views/days";
import { TZDate } from "@date-fns/tz";
import { format, getISODay } from "date-fns";
import { daysBetween, keyIn, keyOfUtc } from "~/features/views/days";
import { dayLabel, timeLabel } from "~/features/views/format";

export type RepeatRule = {
  repeat: Repeat;
  repeatEvery: number;
  repeatWeekdays: number[];
  repeatCount: number | null;
  repeatUntil: string | null;
};

type SeriesTimes = RepeatRule & {
  allDay: boolean;
  seriesStart: Date;
  seriesEnd: Date;
};

// ISO weekday 1 is Monday. 5 January 2026 is a Monday.
const weekdayName = (day: number, pattern: string) =>
  format(new Date(2026, 0, 4 + day), pattern);

function listed(items: string[]) {
  return items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

// "Every 2 weeks on Monday and Wednesday", and "10 times" or "until 1 Jan 2030" apart, so a time can go between.
function ruleParts(rule: RepeatRule, start: Date) {
  const every = rule.repeatEvery;
  const unit = (one: string) =>
    every === 1 ? `Every ${one}` : `Every ${every} ${one}s`;
  const days = rule.repeatWeekdays.length
    ? [...rule.repeatWeekdays].sort((a, b) => a - b)
    : [getISODay(start)];
  const weekdays = days.join() === "1,2,3,4,5";
  const text = {
    none: "Does not repeat",
    daily: unit("day"),
    weekly: weekdays
      ? every === 1
        ? "Every weekday"
        : `${unit("week")} on weekdays`
      : every === 1 && days.length === 1
        ? `Every ${weekdayName(days[0]!, "EEEE")}`
        : `${unit("week")} on ${listed(days.map((day) => weekdayName(day, days.length > 2 ? "EEE" : "EEEE")))}`,
    monthly: `${unit("month")} on the ${format(start, "do")}`,
    yearly: `${unit("year")} on ${format(start, "d MMMM")}`,
  }[rule.repeat];
  const end =
    rule.repeat === "none"
      ? null
      : rule.repeatCount
        ? rule.repeatCount === 1
          ? "once"
          : `${rule.repeatCount} times`
        : rule.repeatUntil
          ? `until ${dayLabel(rule.repeatUntil, "d MMM yyyy")}`
          : null;
  return { text, end };
}

// "Every 2 weeks on Monday and Wednesday, 10 times". `start` is the first start in the event's zone.
export function repeatRuleLabel(rule: RepeatRule, start: Date) {
  const { text, end } = ruleParts(rule, start);
  return end ? `${text}, ${end}` : text;
}

// "Every Tuesday, 15:00–16:00", "Every month on the 31st" or "Every year on 5 December, until 1 Jan 2030".
export function ruleLabel(
  series: SeriesTimes,
  timeZone: string,
  hour12: boolean,
) {
  const zone = series.allDay ? "UTC" : timeZone;
  const { text, end } = ruleParts(series, new TZDate(series.seriesStart, zone));
  const time = series.allDay
    ? null
    : `${timeLabel(series.seriesStart, timeZone, hour12)}–${timeLabel(series.seriesEnd, timeZone, hour12)}`;
  return [text, time, end].filter(Boolean).join(", ");
}

// "Today", "Tomorrow, 09:30" or "Sat 5 Dec · in 12 days".
export function nextLabel(
  next: Date,
  allDay: boolean,
  timeZone: string,
  today: DayKey,
  hour12: boolean,
) {
  const day = allDay ? keyOfUtc(next) : keyIn(next, timeZone);
  const away = daysBetween(today, day);
  const time = allDay ? "" : `, ${timeLabel(next, timeZone, hour12)}`;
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
