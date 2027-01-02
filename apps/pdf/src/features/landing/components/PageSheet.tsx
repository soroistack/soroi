import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

// A section as the top page of a stack. The stack gets thinner down the page (landing.css).
export function PageSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return <div className={cn("pdf-sheet", className)}>{children}</div>;
}
