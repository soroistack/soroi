import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

export function PanelSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={cn("bg-surface rounded-panel shadow-menu", className)}>
      {children}
    </div>
  );
}
