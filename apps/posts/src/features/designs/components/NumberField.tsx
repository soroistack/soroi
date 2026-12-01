import { cn, inputClasses } from "@soroi/ui";

// A small labelled number box. It commits on Enter or blur, so typing "1" on the way to "120"
// does not shrink a headline for a moment.
export function NumberField({
  label,
  value,
  step = 1,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  step?: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
}) {
  const shown = Math.round(value / step) * step;
  return (
    <label className="flex flex-col gap-1">
      <span className="text-fg-subtle text-caption">{label}</span>
      <input
        key={shown}
        type="number"
        defaultValue={Number(shown.toFixed(2))}
        step={step}
        min={min}
        max={max}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
        }}
        onBlur={(event) => {
          const next = Number(event.currentTarget.value);
          if (!Number.isFinite(next)) return;
          const clamped = Math.min(max ?? next, Math.max(min ?? next, next));
          if (clamped !== shown) onChange(clamped);
        }}
        className={cn(inputClasses, "h-8 tabular-nums")}
      />
    </label>
  );
}
