import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

export function StampSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return <div className={cn("mail-stamp", className)}>{children}</div>;
}
