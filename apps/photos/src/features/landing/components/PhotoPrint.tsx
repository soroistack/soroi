import type { ComponentProps } from "react";
import { cn } from "@soroi/ui";

// A section looks like an old photo print, white with a deckle edge.
export function PhotoPrint({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("photos-print", className)} {...props} />;
}
