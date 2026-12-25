import type { ReactNode } from "react";
import { cn } from "~/ui/class-names";

// The app's main panel with its corner ticks.
export function DeploySurface({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "bg-surface-solid rounded-panel shadow-menu deploy-ticks",
        className,
      )}
    >
      {children}
    </div>
  );
}
