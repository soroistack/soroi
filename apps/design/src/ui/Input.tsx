import type { ComponentProps } from "react";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

type InputProps = ComponentProps<"input"> & {
  // Monospace for keys, slugs and tokens.
  mono?: boolean;
};

export function Input({ className, mono = false, ...props }: InputProps) {
  return (
    <input
      className={cn(inputClasses, "h-10", mono && "font-mono", className)}
      {...props}
    />
  );
}
