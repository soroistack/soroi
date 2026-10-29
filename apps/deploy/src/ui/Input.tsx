import type { ComponentProps } from "react";
import { Input as BaseInput } from "@base-ui/react/input";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

type InputProps = ComponentProps<typeof BaseInput> & {
  // Monospace for IDs, IPs, hostnames and keys.
  mono?: boolean;
};

export function Input({ className, mono = false, ...props }: InputProps) {
  return (
    <BaseInput
      className={cn(inputClasses, "h-10", mono && "font-mono", className)}
      {...props}
    />
  );
}
