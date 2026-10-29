import type { ComponentProps, ReactNode } from "react";
import { Switch as BaseSwitch } from "@base-ui/react/switch";
import { cn } from "~/ui/class-names";

type SwitchProps = ComponentProps<typeof BaseSwitch.Root> & {
  label?: ReactNode;
};

export function Switch({ label, className, ...props }: SwitchProps) {
  const control = (
    <BaseSwitch.Root
      className={cn(
        "border-line-strong bg-raised data-checked:border-ion/70 data-checked:bg-ion/25 relative flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-[background-color,border-color,box-shadow] duration-200 data-checked:shadow-[0_0_14px_-4px_var(--color-ion)] data-disabled:cursor-not-allowed data-disabled:opacity-50",
        !label && className,
      )}
      {...props}
    >
      <BaseSwitch.Thumb className="bg-fg-muted data-checked:bg-ion size-[18px] rounded-full shadow-sm transition-[translate,background-color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] data-checked:translate-x-4" />
    </BaseSwitch.Root>
  );

  if (!label) return control;

  return (
    <label
      className={cn(
        "text-fg inline-flex cursor-pointer items-center gap-3 text-sm",
        className,
      )}
    >
      {control}
      {label}
    </label>
  );
}
