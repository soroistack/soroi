import { useState } from "react";
import { cn, inputClasses } from "@soroi/ui";
import { parseTypedTime } from "~/features/fields/typed-input";
import { wallTime } from "~/features/views/format";

const pad = (n: number) => String(n).padStart(2, "0");
const STEPS = Array.from(
  { length: 48 },
  (_, i) => `${pad(Math.floor(i / 2))}:${pad((i % 2) * 30)}`,
);

// A clock time as "HH:mm", shown in the person's 24- or 12-hour format. It takes typed times like
// "930" or "9:30 pm", or a pick from the half hours that open on focus.
export function TimeField({
  value,
  onChange,
  hour12,
  required = false,
  disabled = false,
  className,
  ...aria
}: {
  value: string;
  onChange: (time: string) => void;
  hour12: boolean;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const commit = () => {
    if (typed === null) return;
    // An optional time can be emptied. Unreadable text goes back to the last good time.
    const time = typed.trim() ? parseTypedTime(typed) : required ? null : "";
    if (time !== null) onChange(time);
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
        autoComplete="off"
        required={required}
        disabled={disabled}
        placeholder={hour12 ? "9:00 AM" : "09:00"}
        value={typed ?? (value ? wallTime(value, hour12) : "")}
        onChange={(event) => {
          setTyped(event.target.value);
          setOpen(false);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && typed !== null) {
            event.preventDefault();
            commit();
          }
        }}
        className={cn(inputClasses, "h-10 tabular-nums")}
      />
      {open ? (
        <div
          role="listbox"
          aria-label={aria["aria-label"]}
          ref={scrollToCurrent}
          onMouseDown={(event) => event.preventDefault()}
          className="bg-raised shadow-menu rounded-panel absolute top-full left-0 z-20 mt-1 flex max-h-60 w-full min-w-32 flex-col overflow-y-auto p-1"
        >
          {STEPS.map((step) => (
            <button
              key={step}
              type="button"
              role="option"
              aria-selected={step === value}
              data-near={step === nearestStep(value) || undefined}
              onClick={() => {
                onChange(step);
                setTyped(null);
                setOpen(false);
              }}
              className={cn(
                "rounded-chip cursor-pointer px-2.5 py-1.5 text-left text-sm tabular-nums",
                step === value
                  ? "bg-accent text-accent-ink"
                  : "hover:bg-surface",
              )}
            >
              {wallTime(step, hour12)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// The list opens at the current time. Stable, so it runs only when the list mounts.
function scrollToCurrent(list: HTMLDivElement | null) {
  const near = list?.querySelector<HTMLElement>("[data-near]");
  if (list && near)
    list.scrollTop =
      near.offsetTop - list.clientHeight / 2 + near.offsetHeight / 2;
}

function nearestStep(value: string) {
  const [hour = 0, minute = 0] = value.split(":").map(Number);
  return `${pad(hour)}:${minute < 30 ? "00" : "30"}`;
}
