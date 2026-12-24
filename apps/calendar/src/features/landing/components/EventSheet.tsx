import type { ComponentProps } from "react";
import { cn } from "@soroi/ui";

// A section looks like an event in the week: a flat block in the colour of a calendar.
export function EventSheet({ className, ...props }: ComponentProps<"div">) {
  return (
    <div className={cn("cal-sheet rounded-panel", className)} {...props} />
  );
}
