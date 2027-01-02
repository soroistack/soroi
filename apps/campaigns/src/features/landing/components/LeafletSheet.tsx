import type { ReactNode } from "react";
import { cn } from "@soroi/ui";

export function LeafletSheet({
  className,
  children,
}: {
  className?: string;
  children?: ReactNode;
}) {
  return <div className={cn("news-leaflet", className)}>{children}</div>;
}
