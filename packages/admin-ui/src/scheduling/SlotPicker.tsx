import { cn } from "../theme/class-names";

export type SlotState = "free" | "tight" | "taken" | "closed" | "past";

export interface Slot {
  value: string;
  label: string;
  // Small second line, e.g. "15 min drive".
  detail?: string;
  state: SlotState;
}

interface SlotPickerProps {
  slots: readonly Slot[];
  value: string | null;
  onValueChange: (value: string) => void;
  // States that can still be picked. Staff can often book over a "taken" slot.
  selectable?: readonly SlotState[];
  stateLabels?: Partial<Record<SlotState, string>>;
  className?: string;
}

const stateClasses: Record<SlotState, string> = {
  free: "border-line-strong bg-surface hover:border-accent",
  tight: "border-warning/40 bg-warning-soft hover:border-warning",
  taken: "border-line bg-muted text-fg-muted line-through",
  closed: "border-dashed border-line bg-transparent text-fg-subtle",
  past: "border-line bg-transparent text-fg-subtle/70",
};

const defaultLabels: Record<SlotState, string> = {
  free: "Free",
  tight: "Tight",
  taken: "Taken",
  closed: "Closed",
  past: "Past",
};

export function SlotPicker({
  slots,
  value,
  onValueChange,
  selectable = ["free", "tight"],
  stateLabels,
  className,
}: SlotPickerProps) {
  const labels = { ...defaultLabels, ...stateLabels };
  const shown = (Object.keys(stateClasses) as SlotState[]).filter((state) =>
    slots.some((slot) => slot.state === state),
  );

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div role="radiogroup" className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {slots.map((slot) => {
          const active = slot.value === value;
          const enabled = selectable.includes(slot.state);
          return (
            <button
              key={slot.value}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={!enabled}
              title={labels[slot.state]}
              onClick={() => onValueChange(slot.value)}
              className={cn(
                "rounded-control flex h-14 flex-col items-center justify-center border text-sm tabular-nums transition-colors enabled:cursor-pointer disabled:cursor-not-allowed",
                active ? "border-accent bg-accent text-accent-fg" : stateClasses[slot.state],
              )}
            >
              <span className="font-medium">{slot.label}</span>
              {slot.detail ? (
                <span className={cn("text-2xs", active ? "text-accent-fg/80" : "text-fg-muted")}>
                  {slot.detail}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {shown.length > 1 ? (
        <div className="text-fg-muted flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {shown.map((state) => (
            <span key={state} className="flex items-center gap-1.5">
              <span className={cn("size-3 rounded-sm border", stateClasses[state])} />
              {labels[state]}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
