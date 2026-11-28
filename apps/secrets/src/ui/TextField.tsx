import type { ComponentProps } from "react";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

export function TextField({
  label,
  className,
  ...props
}: ComponentProps<"input"> & { label: string }) {
  return (
    <label className={cn("flex flex-col gap-1.5", className)}>
      <span className="text-sm font-medium">{label}</span>
      <input className={cn(inputClasses, "h-10")} {...props} />
    </label>
  );
}
