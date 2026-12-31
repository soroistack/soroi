import { cn } from "@soroi/ui";

export function SwitchRow({
  label,
  hint,
  on,
  onToggle,
}: {
  label: string;
  hint: string;
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-6">
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="font-medium">{label}</span>
        <span className="text-fg-muted text-sm">{hint}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        onClick={onToggle}
        className={cn(
          "mt-0.5 flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors duration-150",
          on ? "bg-accent" : "bg-line-strong",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "size-4 rounded-full transition-transform duration-150",
            on ? "bg-accent-ink translate-x-4" : "bg-surface",
          )}
        />
      </button>
    </label>
  );
}
