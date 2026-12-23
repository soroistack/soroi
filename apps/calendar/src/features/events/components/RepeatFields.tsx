import type { EventForm, RepeatEnds } from "~/features/events/event-form";
import type { RepeatPreset } from "~/features/events/repeat-presets";
import { useState } from "react";
import { cn, inputClasses } from "@soroi/ui";
import { MAX_REPEAT_COUNT, MAX_REPEAT_EVERY } from "~/features/events/repeat";
import {
  ownWeekday,
  presetFields,
  presetLabel,
  presetOf,
  REPEAT_PRESETS,
  ruleOfForm,
  UNITS,
} from "~/features/events/repeat-presets";
import { DateField } from "~/features/fields/components/DateField";

const field = cn(inputClasses, "h-10");
const WEEKDAYS = [
  { day: 1, short: "M", name: "Monday" },
  { day: 2, short: "T", name: "Tuesday" },
  { day: 3, short: "W", name: "Wednesday" },
  { day: 4, short: "T", name: "Thursday" },
  { day: 5, short: "F", name: "Friday" },
  { day: 6, short: "S", name: "Saturday" },
  { day: 7, short: "S", name: "Sunday" },
];
const ENDS: { value: RepeatEnds; label: string }[] = [
  { value: "never", label: "Never" },
  { value: "on", label: "On a date" },
  { value: "after", label: "After" },
];

// 0 while the field is empty. Saving and leaving the field make it at least 1.
const whole = (value: string, max: number) =>
  Math.min(max, Math.max(0, Math.floor(Number(value)) || 0));

// The Repeat menu with Google-style presets, a custom rule (every n days, weeks, months or years,
// on chosen weekdays) and how the series ends.
export function RepeatFields({
  form,
  set,
}: {
  form: EventForm;
  set: (changes: Partial<EventForm>) => void;
}) {
  const [custom, setCustom] = useState(
    () => presetOf(form, form.startDate) === "custom",
  );
  const preset: RepeatPreset = custom
    ? "custom"
    : presetOf(form, form.startDate);
  const weekdays = form.repeatWeekdays.length
    ? form.repeatWeekdays
    : [ownWeekday(form.startDate)];

  const pick = (next: RepeatPreset) => {
    if (next === "custom") {
      setCustom(true);
      // A rule to start from when the event did not repeat yet.
      if (form.repeat === "none") set(presetFields("weekly"));
      return;
    }
    setCustom(false);
    set(presetFields(next));
  };

  const toggleDay = (day: number) => {
    const next = weekdays.includes(day)
      ? weekdays.filter((item) => item !== day)
      : [...weekdays, day].sort((a, b) => a - b);
    // A weekly series needs at least one day.
    if (next.length) set({ repeatWeekdays: next });
  };

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium">Repeat</span>
        <select
          value={preset}
          onChange={(event) => pick(event.target.value as RepeatPreset)}
          className={cn(field, "cursor-pointer")}
        >
          {REPEAT_PRESETS.map((item) => (
            <option key={item} value={item}>
              {presetLabel(item, form.startDate)}
            </option>
          ))}
        </select>
      </label>
      {custom ? (
        <div className="bg-canvas rounded-control flex flex-col gap-3 p-3">
          <div className="flex items-center gap-2 text-sm">
            Every
            <input
              type="number"
              aria-label="Repeat every"
              min={1}
              max={MAX_REPEAT_EVERY}
              value={form.repeatEvery || ""}
              onBlur={() => set({ repeatEvery: form.repeatEvery || 1 })}
              onChange={(event) =>
                set({
                  repeatEvery: whole(event.target.value, MAX_REPEAT_EVERY),
                })
              }
              className={cn(field, "w-16 tabular-nums")}
            />
            <select
              aria-label="Repeat unit"
              value={form.repeat}
              onChange={(event) =>
                set({
                  repeat: event.target.value as EventForm["repeat"],
                  repeatWeekdays: [],
                })
              }
              className={cn(field, "w-32 cursor-pointer")}
            >
              {UNITS.map((unit) => (
                <option key={unit.repeat} value={unit.repeat}>
                  {form.repeatEvery === 1 ? unit.one : `${unit.one}s`}
                </option>
              ))}
            </select>
          </div>
          {form.repeat === "weekly" ? (
            <div
              role="group"
              aria-label="On these days"
              className="flex gap-1.5"
            >
              {WEEKDAYS.map((item) => (
                <button
                  key={item.day}
                  type="button"
                  aria-label={item.name}
                  aria-pressed={weekdays.includes(item.day)}
                  title={item.name}
                  onClick={() => toggleDay(item.day)}
                  className={cn(
                    "grid size-8 cursor-pointer place-items-center rounded-full text-xs font-medium transition-colors",
                    weekdays.includes(item.day)
                      ? "bg-accent text-accent-ink"
                      : "bg-raised text-fg-muted hover:text-fg",
                  )}
                >
                  {item.short}
                </button>
              ))}
            </div>
          ) : null}
          <p className="text-fg-subtle text-caption">
            {ruleOfForm(form, form.startDate)}
          </p>
        </div>
      ) : null}
      {form.repeat === "none" ? null : (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Repeat ends</span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Repeat ends"
              value={form.repeatEnds}
              onChange={(event) =>
                set({ repeatEnds: event.target.value as RepeatEnds })
              }
              className={cn(field, "w-36 cursor-pointer")}
            >
              {ENDS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
            {form.repeatEnds === "on" ? (
              <DateField
                aria-label="Last day"
                required
                min={form.startDate}
                value={form.repeatUntil}
                onChange={(day) => set({ repeatUntil: day })}
                className="w-full sm:w-44"
              />
            ) : null}
            {form.repeatEnds === "after" ? (
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="number"
                  aria-label="Number of times"
                  min={1}
                  max={MAX_REPEAT_COUNT}
                  value={form.repeatCount || ""}
                  onBlur={() => set({ repeatCount: form.repeatCount || 1 })}
                  onChange={(event) =>
                    set({
                      repeatCount: whole(event.target.value, MAX_REPEAT_COUNT),
                    })
                  }
                  className={cn(field, "w-20 tabular-nums")}
                />
                times
              </label>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
