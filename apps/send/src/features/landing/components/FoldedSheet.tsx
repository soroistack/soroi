import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

// A letter that was folded twice to fit its envelope.
export function FoldedSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return <div className={cn("send-folded", className)}>{children}</div>;
}
