import type { ComponentProps } from "react";
import { Field } from "@base-ui/react/field";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

type TextareaProps = ComponentProps<"textarea"> & { mono?: boolean };

export function Textarea({ className, mono = false, ...props }: TextareaProps) {
  return (
    <Field.Control
      render={
        <textarea
          className={cn(
            inputClasses,
            "min-h-24 resize-y py-2.5 leading-relaxed",
            mono && "font-mono text-[0.8125rem]",
            className,
          )}
          {...props}
        />
      }
    />
  );
}
