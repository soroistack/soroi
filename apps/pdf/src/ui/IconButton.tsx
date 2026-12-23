import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

// A square toolbar button with only an icon. The label shows as a tooltip.
export function IconButton({
  label,
  onClick,
  disabled,
  pressed,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded-chip flex size-8 shrink-0 cursor-pointer items-center justify-center transition-colors disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-4",
        pressed
          ? "bg-accent text-accent-ink"
          : "text-fg-muted hover:not-disabled:bg-raised hover:not-disabled:text-fg",
      )}
    >
      {children}
    </button>
  );
}
