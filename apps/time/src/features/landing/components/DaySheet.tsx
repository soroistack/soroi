import type { ComponentProps } from "react";
import { cn } from "@soroi/ui";
import { DayLine } from "~/features/landing/components/DayLine";
import { wholeDay } from "~/features/landing/day-line";

// A section with the line of the day on top. landing.css fills the day further in each section.
export function DaySheet({
  className,
  children,
  ...props
}: ComponentProps<"div">) {
  return (
    <div className={cn("day-sheet rounded-panel", className)} {...props}>
      <DayLine work={wholeDay} />
      {children}
    </div>
  );
}
