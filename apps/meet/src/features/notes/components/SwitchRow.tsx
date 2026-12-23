import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

export function SwitchRow({
  label,
  hint,
  on,
  onToggle,
}: {
  label: string;
  hint: ReactNode;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="font-medium">{label}</span>
        <span className="text-fg-muted text-caption">{hint}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={onToggle}
        className={cn(
          "mt-0.5 flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors",
          on ? "bg-accent" : "bg-line-strong",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "size-4 rounded-full transition-transform",
            on ? "bg-accent-ink translate-x-4" : "bg-surface",
          )}
        />
      </button>
    </label>
  );
}
