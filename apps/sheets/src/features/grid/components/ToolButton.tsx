import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

export function ToolButton({
  label,
  keys,
  active = false,
  onClick,
  children,
}: {
  label: string;
  keys?: string;
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={keys ? `${label} (${keys})` : label}
      aria-label={label}
      aria-pressed={active || undefined}
      // The grid keeps the focus, so the selection stays where it is.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        "rounded-chip text-fg-muted hover:bg-raised hover:text-fg flex size-8 shrink-0 cursor-pointer items-center justify-center transition-colors [&_svg]:size-4",
        active && "bg-raised text-fg",
      )}
    >
      {children}
    </button>
  );
}
