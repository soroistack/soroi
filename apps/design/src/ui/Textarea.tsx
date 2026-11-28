import type { ComponentProps } from "react";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        inputClasses,
        "field-sizing-content min-h-20 py-2",
        className,
      )}
      {...props}
    />
  );
}
