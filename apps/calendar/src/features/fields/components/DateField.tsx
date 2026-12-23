import type { DayKey } from "~/features/views/days";
import { useState } from "react";
import { cn, inputClasses } from "@soroi/ui";
import { useRouteContext } from "@tanstack/react-router";
import { CalendarDays } from "lucide-react";
import { MonthPicker } from "~/features/fields/components/MonthPicker";
import { parseTypedDate } from "~/features/fields/typed-input";
import { todayIn } from "~/features/views/days";
import { euDate } from "~/features/views/format";

// A date typed as DD.MM.YYYY, or picked from a month that opens on focus. Browsers show their own
// date inputs in the system's format, often MM/DD/YYYY, so Calendar has its own.
export function DateField({
  value,
  onChange,
  min,
  required = false,
  placeholder = "DD.MM.YYYY",
  className,
  ...aria
}: {
  value: DayKey;
  onChange: (day: DayKey) => void;
  min?: DayKey;
  required?: boolean;
  placeholder?: string;
  className?: string;
  "aria-label"?: string;
  id?: string;
}) {
  const { session } = useRouteContext({ from: "/_app" });
  // The repeat demo on the landing page has no session.
  const today = todayIn(session?.timeZone ?? "UTC");
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  // Unreadable text goes back to the last good date.
  const commit = () => {
    if (typed === null) return;
    const text = typed.trim();
    if (!text && !required) onChange("");
    const day = text && parseTypedDate(text, Number(today.slice(0, 4)));
    if (day) onChange(min && day < min ? min : day);
    setTyped(null);
  };

  return (
    <div
      className={cn("relative", className)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          commit();
          setOpen(false);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <input
        {...aria}
        inputMode="numeric"
        autoComplete="off"
        required={required}
        placeholder={placeholder}
        value={typed ?? euDate(value)}
        onChange={(event) => setTyped(event.target.value)}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && typed !== null) {
            event.preventDefault();
            commit();
            setOpen(false);
          }
        }}
        className={cn(inputClasses, "h-10 pr-9 tabular-nums")}
      />
      <CalendarDays className="text-fg-subtle pointer-events-none absolute top-3 right-3 size-4" />
      {open ? (
        <div
          // Keeps the focus in the input, so a click in the month does not close it.
          onMouseDown={(event) => event.preventDefault()}
          className="bg-raised shadow-menu rounded-panel absolute top-full left-0 z-20 mt-1 p-3"
        >
          <MonthPicker
            value={value || null}
            today={today}
            min={min}
            onPick={(day) => {
              onChange(day);
              setTyped(null);
              setOpen(false);
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
