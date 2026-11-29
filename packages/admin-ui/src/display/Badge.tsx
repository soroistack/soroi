import type { ReactNode } from "react";
import type { BadgeTone } from "./badge-tones";
import { cn } from "../theme/class-names";
import { badgeToneClasses } from "./badge-tones";

interface BadgeProps {
  tone?: BadgeTone;
  // A dot before the text. Use it for statuses.
  dot?: boolean;
  children: ReactNode;
  className?: string;
}

export function Badge({
  tone = "neutral",
  dot = true,
  children,
  className,
}: BadgeProps) {
  return (
    <span
      className={cn(
        "rounded-chip inline-flex h-6 items-center gap-1.5 px-2 text-xs font-medium whitespace-nowrap",
        badgeToneClasses[tone],
        className,
      )}
    >
      {dot ? <span className="size-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}
