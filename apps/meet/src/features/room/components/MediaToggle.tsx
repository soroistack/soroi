import type { LucideIcon } from "lucide-react";
import { cn } from "@soroi/ui";

// A round call button. Off shows a red fill, so a muted microphone is easy to see.
export function MediaToggle({
  on,
  label,
  onIcon: OnIcon,
  offIcon: OffIcon,
  onClick,
  disabled,
}: {
  on: boolean;
  label: string;
  onIcon: LucideIcon;
  offIcon: LucideIcon;
  onClick: () => void;
  disabled?: boolean;
}) {
  const Icon = on ? OnIcon : OffIcon;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={on}
      title={label}
      className={cn(
        "grid size-12 shrink-0 cursor-pointer place-items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        on
          ? "bg-raised text-fg hover:not-disabled:bg-line-strong"
          : "bg-danger text-canvas hover:not-disabled:bg-danger/85",
      )}
    >
      <Icon className="size-5" />
    </button>
  );
}
