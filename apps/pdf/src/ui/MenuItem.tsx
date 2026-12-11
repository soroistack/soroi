import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

export function MenuItem({
  onClick,
  danger = false,
  children,
}: {
  onClick: () => void;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cn(
        "rounded-chip hover:bg-raised flex w-full cursor-pointer items-center gap-2.5 px-2.5 py-1.5 text-left text-sm transition-colors [&_svg]:size-4 [&_svg]:shrink-0",
        danger ? "text-danger" : "text-fg",
      )}
    >
      {children}
    </button>
  );
}
