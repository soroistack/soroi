import type { ComponentProps } from "react";
import { cn } from "~/ui/class-names";

export function Label({ className, ...props }: ComponentProps<"label">) {
  return (
    <label
      className={cn("text-fg text-sm font-medium select-none", className)}
      {...props}
    />
  );
}
