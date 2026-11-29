import type { ReactNode } from "react";
import { cn } from "../theme/class-names";

interface CodeProps {
  // Short codes: license plates, SKUs, order numbers.
  children: ReactNode;
  // "chip" adds a border, like a plate.
  variant?: "plain" | "chip";
  className?: string;
}

export function Code({ children, variant = "plain", className }: CodeProps) {
  return (
    <code
      className={cn(
        "text-code font-mono whitespace-nowrap tabular-nums",
        variant === "chip" &&
          "border-line-strong bg-surface rounded-chip border px-1.5 py-0.5 text-xs",
        className,
      )}
    >
      {children}
    </code>
  );
}
