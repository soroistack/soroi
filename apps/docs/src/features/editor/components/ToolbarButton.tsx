import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

export function ToolbarButton({
  label,
  shortcut,
  active = false,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  shortcut?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={shortcut ? `${label} (${shortcut})` : label}
      disabled={disabled}
      // Keeps the text selection in the editor.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        "rounded-chip text-fg-muted hover:not-disabled:bg-raised hover:not-disabled:text-fg flex size-8 shrink-0 cursor-pointer items-center justify-center transition-colors disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-4",
        active &&
          "bg-accent/12 text-accent hover:not-disabled:bg-accent/18 hover:not-disabled:text-accent",
      )}
    >
      {children}
    </button>
  );
}
