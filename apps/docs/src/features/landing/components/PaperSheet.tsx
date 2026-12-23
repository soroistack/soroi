import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

// A section as a sheet of paper, with the corners of its margins drawn in.
export function PaperSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={cn("docs-section bg-surface", className)}>{children}</div>
  );
}
