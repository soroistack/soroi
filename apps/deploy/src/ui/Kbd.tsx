import type { ComponentProps } from "react";
import { cn } from "~/ui/class-names";

export function Kbd({ className, ...props }: ComponentProps<"kbd">) {
  return (
    <kbd
      className={cn(
        "rounded-chip border-line-strong bg-raised/70 text-fg-muted inline-flex h-5 min-w-5 items-center justify-center border px-1.5 font-mono text-[0.6875rem] leading-none shadow-[inset_0_-1px_0_var(--color-line-strong)]",
        className,
      )}
      {...props}
    />
  );
}
