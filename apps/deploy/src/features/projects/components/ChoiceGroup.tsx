import type { ReactNode } from "react";
import { motion } from "motion/react";
import { cn } from "~/ui/class-names";
import { spring } from "~/ui/motion-presets";

interface Choice<TValue extends string> {
  value: TValue;
  label: ReactNode;
  // A second line, e.g. specs or a price.
  detail?: ReactNode;
  disabled?: boolean;
}

interface ChoiceGroupProps<TValue extends string> {
  // Names the group for screen readers.
  label: string;
  // Unique per page, so the moving highlight stays in its own group.
  id: string;
  choices: readonly Choice<TValue>[];
  value: TValue;
  onChange: (value: TValue) => void;
  className?: string;
}

// A row of mutually exclusive options. Arrow keys move between them, like a radio group.
export function ChoiceGroup<TValue extends string>({
  label,
  id,
  choices,
  value,
  onChange,
  className,
}: ChoiceGroupProps<TValue>) {
  const enabled = choices.filter((choice) => !choice.disabled);

  function move(offset: number) {
    const index = enabled.findIndex((choice) => choice.value === value);
    const next = enabled[(index + offset + enabled.length) % enabled.length];
    if (next) onChange(next.value);
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "border-line bg-raised/40 rounded-control flex gap-1 border p-1",
        className,
      )}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight" || event.key === "ArrowDown") {
          event.preventDefault();
          move(1);
        }
        if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
          event.preventDefault();
          move(-1);
        }
      }}
    >
      {choices.map((choice) => {
        const selected = choice.value === value;
        return (
          <button
            key={choice.value}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            disabled={choice.disabled}
            onClick={() => onChange(choice.value)}
            className={cn(
              "rounded-chip relative flex min-h-9 flex-1 cursor-pointer flex-col items-center justify-center px-2 py-1.5 text-center text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40",
              selected ? "text-fg" : "text-fg-muted hover:text-fg",
            )}
          >
            {selected ? (
              <motion.span
                layoutId={`choice-${id}`}
                transition={spring.snappy}
                className="border-line-strong bg-surface-solid rounded-chip absolute inset-0 border shadow-sm"
              />
            ) : null}
            <span className="relative font-medium whitespace-nowrap">
              {choice.label}
            </span>
            {choice.detail ? (
              <span className="text-fg-subtle relative font-mono text-[0.6875rem] tabular-nums">
                {choice.detail}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
