import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

// One row of a toolbar menu.
export function MenuRow({
  onSelect,
  disabled = false,
  danger = false,
  children,
}: {
  onSelect: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onSelect}
      className={cn(
        "rounded-chip hover:not-disabled:bg-raised flex h-8 w-full cursor-pointer items-center gap-2.5 px-2 text-left text-sm whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-40 [&_svg]:size-4 [&_svg]:shrink-0",
        danger ? "text-danger" : "text-fg",
      )}
    >
      {children}
    </button>
  );
}
