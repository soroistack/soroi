import type { LucideIcon } from "lucide-react";
import { cn } from "@soroi/ui";

export function FormatButton({
  label,
  title,
  icon: Icon,
  active,
  disabled,
  onClick,
}: {
  label: string;
  title: string;
  icon: LucideIcon;
  active: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={title}
      disabled={disabled}
      // mousedown keeps the editor focused, so the selection stays.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        "rounded-chip grid h-8 w-7 shrink-0 cursor-pointer place-items-center transition-colors",
        active
          ? "bg-accent/15 text-accent"
          : "text-fg-subtle hover:bg-surface hover:text-fg",
      )}
    >
      <Icon className="size-4" />
    </button>
  );
}
