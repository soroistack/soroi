import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { cn } from "../theme/class-names";

export interface Choice<TValue extends string> {
  value: TValue;
  label: ReactNode;
  description?: ReactNode;
  // Right-aligned text, e.g. a price.
  detail?: ReactNode;
  icon?: LucideIcon;
  disabled?: boolean;
}

interface ChoiceCardsProps<TValue extends string> {
  options: readonly Choice<TValue>[];
  value: TValue | null;
  onValueChange: (value: TValue) => void;
  columns?: 1 | 2 | 3 | 4;
  // Accessible name of the group, e.g. "Rim size".
  label: string;
  className?: string;
}

const columnClasses = {
  1: "",
  2: "sm:grid-cols-2",
  3: "sm:grid-cols-2 lg:grid-cols-3",
  4: "grid-cols-2 lg:grid-cols-4",
} as const;

// Radio buttons as cards, for choices that need a description or a price.
export function ChoiceCards<TValue extends string>({
  options,
  value,
  onValueChange,
  columns = 2,
  label,
  className,
}: ChoiceCardsProps<TValue>) {
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      onValueChange={(next) => onValueChange(next as TValue)}
      className={cn("grid gap-2", columnClasses[columns], className)}
    >
      {options.map((option) => {
        const Icon = option.icon;
        return (
          <Radio.Root
            key={option.value}
            value={option.value}
            disabled={option.disabled}
            className="border-line-strong bg-surface hover:bg-hover data-checked:border-accent data-checked:bg-accent-soft/50 rounded-control flex cursor-pointer items-start gap-3 border p-3 text-left transition-colors data-disabled:cursor-not-allowed data-disabled:opacity-50"
          >
            <span className="border-line-strong in-data-checked:border-accent mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border">
              <Radio.Indicator className="bg-accent size-2 rounded-full" />
            </span>
            {Icon ? <Icon className="text-fg-muted mt-0.5 size-4 shrink-0" /> : null}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-sm font-medium">{option.label}</span>
              {option.description ? (
                <span className="text-fg-muted text-xs">{option.description}</span>
              ) : null}
            </span>
            {option.detail ? (
              <span className="shrink-0 text-sm font-medium tabular-nums">{option.detail}</span>
            ) : null}
          </Radio.Root>
        );
      })}
    </RadioGroup>
  );
}
