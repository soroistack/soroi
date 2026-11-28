import type { ComponentProps, ReactNode } from "react";
import { Switch } from "@base-ui/react/switch";
import { cn } from "../theme/class-names";

type ToggleProps = ComponentProps<typeof Switch.Root> & {
  label?: ReactNode;
  description?: ReactNode;
};

export function Toggle({ label, description, className, ...props }: ToggleProps) {
  const control = (
    <Switch.Root
      className={cn(
        "bg-line-strong data-checked:bg-accent relative flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors data-disabled:cursor-not-allowed data-disabled:opacity-50",
        !label && className,
      )}
      {...props}
    >
      <Switch.Thumb className="size-4 rounded-full bg-white shadow-sm transition-transform duration-200 data-checked:translate-x-4" />
    </Switch.Root>
  );

  if (!label) return control;

  return (
    <label className={cn("flex cursor-pointer items-start gap-3", className)}>
      <span className="pt-0.5">{control}</span>
      <span className="flex flex-col gap-0.5">
        <span className="text-sm font-medium">{label}</span>
        {description ? (
          <span className="text-fg-muted text-xs">{description}</span>
        ) : null}
      </span>
    </label>
  );
}
