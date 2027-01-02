import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

// A divider from a binder, with its tab on the top edge.
export function TabSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className="apis-divider">
      <div className={cn("bg-surface rounded-panel", className)}>
        {children}
      </div>
    </div>
  );
}
