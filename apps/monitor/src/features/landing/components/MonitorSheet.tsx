import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

// A section whose top edge is an uptime line: low where the thread comes in, then back up.
export function MonitorSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return <div className={cn("mon-sheet", className)}>{children}</div>;
}
