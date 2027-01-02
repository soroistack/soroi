import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

// A section in the land colour of the map. Its demo map runs into it without an edge.
export function MapSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "map-sheet rounded-panel relative overflow-hidden",
        className,
      )}
    >
      {children}
    </div>
  );
}
