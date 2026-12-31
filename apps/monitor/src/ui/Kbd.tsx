import type { ComponentProps } from "react";
import { cn } from "~/ui/class-names";

export function Kbd({ className, ...props }: ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "rounded-chip border-line-strong bg-raised/60 shadow-kbd text-2xs text-fg-muted inline-flex h-5 min-w-5 items-center justify-center border px-1 font-mono",
        className,
      )}
      {...props}
    />
  );
}
