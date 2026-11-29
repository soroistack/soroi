import { Select } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { popupClasses, popupItemClasses } from "../overlays/popup-classes";
import { cn } from "../theme/class-names";

export interface FilterOption<TValue extends string> {
  value: TValue;
  label: string;
}

interface FilterSelectProps<TValue extends string> {
  // Shown before the value: "Status: Paid". Leave out to show the value only.
  label?: string;
  options: readonly FilterOption<TValue>[];
  value: TValue;
  onValueChange: (value: TValue) => void;
}

// A toolbar filter that shows its label and the chosen value on the button.
export function FilterSelect<TValue extends string>({
  label,
  options,
  value,
  onValueChange,
}: FilterSelectProps<TValue>) {
  const current = options.find((option) => option.value === value);

  return (
    <Select.Root
      items={options}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onValueChange(next);
      }}
    >
      <Select.Trigger className="border-line-strong bg-surface hover:bg-hover rounded-control data-popup-open:border-accent flex h-9 cursor-pointer items-center gap-2 border px-3 text-sm whitespace-nowrap transition-colors">
        {label ? (
          <span>
            {label}: <span className="font-medium">{current?.label}</span>
          </span>
        ) : (
          <span>{current?.label}</span>
        )}
        <ChevronDown className="text-fg-subtle size-4" />
      </Select.Trigger>
      <Select.Portal>
        <Select.Positioner
          className="z-50 outline-none"
          sideOffset={6}
          align="start"
          alignItemWithTrigger={false}
        >
          <Select.Popup className={cn(popupClasses, "min-w-44")}>
            <Select.List>
              {options.map((option) => (
                <Select.Item
                  key={option.value}
                  value={option.value}
                  className={popupItemClasses}
                >
                  <Select.ItemText className="flex-1">
                    {option.label}
                  </Select.ItemText>
                  <Select.ItemIndicator>
                    <Check className="text-accent!" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.List>
          </Select.Popup>
        </Select.Positioner>
      </Select.Portal>
    </Select.Root>
  );
}
