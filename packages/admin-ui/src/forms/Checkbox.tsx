import type { ComponentProps, ReactNode } from "react";
import { Checkbox as BaseCheckbox } from "@base-ui/react/checkbox";
import { Check, Minus } from "lucide-react";
import { cn } from "../theme/class-names";

type CheckboxProps = ComponentProps<typeof BaseCheckbox.Root> & {
  label?: ReactNode;
};

export function Checkbox({ label, className, ...props }: CheckboxProps) {
  const box = (
    <BaseCheckbox.Root
      className={cn(
        "border-line-strong bg-surface text-accent-fg data-checked:border-accent data-checked:bg-accent data-indeterminate:border-accent data-indeterminate:bg-accent flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-sm border transition-colors data-disabled:cursor-not-allowed data-disabled:opacity-50",
        !label && className,
      )}
      {...props}
    >
      <BaseCheckbox.Indicator className="flex">
        <Check
          className="size-3 in-data-indeterminate:hidden"
          strokeWidth={3}
        />
        <Minus
          className="hidden size-3 in-data-indeterminate:block"
          strokeWidth={3}
        />
      </BaseCheckbox.Indicator>
    </BaseCheckbox.Root>
  );

  if (!label) return box;

  return (
    <label
      className={cn(
        "text-fg inline-flex cursor-pointer items-center gap-2.5 text-sm",
        className,
      )}
    >
      {box}
      {label}
    </label>
  );
}
