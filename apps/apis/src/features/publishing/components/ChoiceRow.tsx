import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

// One thing that goes out on the public page or stays private.
export function ChoiceRow({
  checked,
  mixed = false,
  disabled = false,
  strong = false,
  note,
  onChange,
  children,
}: {
  checked: boolean;
  mixed?: boolean;
  disabled?: boolean;
  strong?: boolean;
  note?: ReactNode;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label
      className={cn(
        "rounded-control -mx-3 flex min-h-11 items-center gap-3 px-3 py-1.5 transition-colors duration-150 sm:min-h-9",
        disabled ? "cursor-default" : "hover:bg-raised cursor-pointer",
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        ref={(input) => {
          if (input) input.indeterminate = mixed;
        }}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="accent-accent size-4 shrink-0"
      />
      <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
        <span
          className={cn(
            "flex min-w-0 flex-wrap items-baseline gap-x-3 text-sm transition-colors duration-150",
            strong && "font-semibold",
            !checked && !mixed && "text-fg-subtle",
          )}
        >
          {children}
        </span>
        {note ? (
          <span className="text-fg-muted text-caption">{note}</span>
        ) : null}
      </span>
    </label>
  );
}
