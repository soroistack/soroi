import type { EventForm } from "~/features/events/event-form";
import type { Repeat } from "~/features/events/repeat";
import type { DayKey } from "~/features/views/days";
import { TZDate } from "@date-fns/tz";
import { getISODay } from "date-fns";
import { repeatRuleLabel } from "~/features/events/series-label";
import { utcOfKey } from "~/features/views/days";

// The choices of the Repeat menu. "weekdays" is a weekly series on Monday to Friday.
export const REPEAT_PRESETS = [
  "none",
  "daily",
  "weekly",
  "weekdays",
  "monthly",
  "yearly",
  "custom",
] as const;

export type RepeatPreset = (typeof REPEAT_PRESETS)[number];

export const WORK_DAYS = [1, 2, 3, 4, 5];

type RepeatPart = Pick<EventForm, "repeat" | "repeatEvery" | "repeatWeekdays">;

const startOf = (day: DayKey) => new TZDate(utcOfKey(day), "UTC");

export const ownWeekday = (day: DayKey) => getISODay(startOf(day));

// The preset a stored series matches, or "custom".
export function presetOf(form: RepeatPart, startDate: DayKey): RepeatPreset {
  if (form.repeat === "none") return "none";
  if (form.repeatEvery !== 1) return "custom";
  if (form.repeat !== "weekly") return form.repeat;
  const days = form.repeatWeekdays.join();
  if (!days || days === String(ownWeekday(startDate))) return "weekly";
  if (days === WORK_DAYS.join()) return "weekdays";
  return "custom";
}

// The form values of a preset. Custom keeps what the form has, so a preset can be the starting point.
export function presetFields(
  preset: Exclude<RepeatPreset, "custom">,
): RepeatPart {
  if (preset === "weekdays")
    return { repeat: "weekly", repeatEvery: 1, repeatWeekdays: WORK_DAYS };
  return { repeat: preset, repeatEvery: 1, repeatWeekdays: [] };
}

export function presetLabel(preset: RepeatPreset, startDate: DayKey) {
  if (preset === "custom") return "Custom…";
  if (preset === "weekdays") return "Every weekday (Monday to Friday)";
  return repeatRuleLabel(
    { ...presetFields(preset), repeatCount: null, repeatUntil: null },
    startOf(startDate),
  );
}

export function ruleOfForm(form: RepeatPart, startDate: DayKey) {
  return repeatRuleLabel(
    { ...form, repeatCount: null, repeatUntil: null },
    startOf(startDate),
  );
}

export const UNITS: { repeat: Exclude<Repeat, "none">; one: string }[] = [
  { repeat: "daily", one: "day" },
  { repeat: "weekly", one: "week" },
  { repeat: "monthly", one: "month" },
  { repeat: "yearly", one: "year" },
];
