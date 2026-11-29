import type { ComponentProps, ReactNode } from "react";
import { cn } from "../theme/class-names";
import { useFieldControl } from "./field-context";
import { inputClasses } from "./input-classes";

type TextInputProps = Omit<ComponentProps<"input">, "prefix"> & {
  // Text or an icon inside the input, e.g. "€" or "kg".
  prefix?: ReactNode;
  suffix?: ReactNode;
};

export function TextInput({
  prefix,
  suffix,
  className,
  ...props
}: TextInputProps) {
  const control = useFieldControl(props);
  const input = (
    <input
      {...props}
      {...control}
      className={cn(
        inputClasses,
        prefix ? "pl-8" : null,
        suffix ? "pr-10" : null,
        !prefix && !suffix && className,
      )}
    />
  );

  if (!prefix && !suffix) return input;

  return (
    <div className={cn("relative", className)}>
      {prefix ? (
        <span className="text-fg-subtle pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm [&_svg]:size-4">
          {prefix}
        </span>
      ) : null}
      {input}
      {suffix ? (
        <span className="text-fg-subtle pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm">
          {suffix}
        </span>
      ) : null}
    </div>
  );
}
