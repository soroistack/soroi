import type { ComponentProps, ReactNode } from "react";
import { Checkbox as BaseCheckbox } from "@base-ui/react/checkbox";
import { Check, Minus } from "lucide-react";
import { cn } from "~/ui/class-names";

type CheckboxProps = ComponentProps<typeof BaseCheckbox.Root> & {
  label?: ReactNode;
};

export function Checkbox({ label, className, ...props }: CheckboxProps) {
  const box = (
    <BaseCheckbox.Root
      className={cn(
        "border-line-strong bg-raised/50 text-ion-ink hover:border-ion/60 data-checked:border-ion data-checked:bg-ion data-indeterminate:border-ion data-indeterminate:bg-ion flex size-[18px] shrink-0 cursor-pointer items-center justify-center rounded-[5px] border transition-[background-color,border-color,box-shadow] duration-150 data-checked:shadow-[0_0_12px_-2px_var(--color-ion)] data-disabled:cursor-not-allowed data-disabled:opacity-50",
        !label && className,
      )}
      {...props}
    >
      <BaseCheckbox.Indicator className="flex transition-[scale,opacity] duration-150 data-ending-style:scale-50 data-ending-style:opacity-0 data-starting-style:scale-50 data-starting-style:opacity-0">
        {props.indeterminate ? (
          <Minus className="size-3.5" strokeWidth={3} />
        ) : (
          <Check className="size-3.5" strokeWidth={3} />
        )}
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
