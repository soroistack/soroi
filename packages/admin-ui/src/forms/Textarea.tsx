import type { ComponentProps } from "react";
import { cn } from "../theme/class-names";
import { useFieldControl } from "./field-context";
import { inputClasses } from "./input-classes";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  const control = useFieldControl(props);
  return (
    <textarea
      rows={4}
      {...props}
      {...control}
      className={cn(inputClasses, "h-auto min-h-20 py-2", className)}
    />
  );
}
