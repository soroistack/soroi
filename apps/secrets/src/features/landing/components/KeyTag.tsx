import type { ComponentProps } from "react";
import { cn } from "@soroi/ui";

// A section looks like the tag on a key. The thread ends in the ring on its edge.
export function KeyTag({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("secrets-tag", className)} {...props} />;
}
