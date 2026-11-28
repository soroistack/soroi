import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { popupClasses, popupItemClasses } from "../overlays/popup-classes";
import { cn } from "../theme/class-names";
import { useFieldControl } from "./field-context";
import { inputClasses } from "./input-classes";

export interface SelectOption<TValue extends string> {
  value: TValue;
  label: string;
  disabled?: boolean;
}

interface SelectProps<TValue extends string> {
  options: readonly SelectOption<TValue>[];
  value?: TValue | null;
  defaultValue?: TValue;
  onValueChange?: (value: TValue) => void;
  placeholder?: string;
  name?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
}

export function Select<TValue extends string>({
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder = "Select",
  name,
  id,
  disabled,
  className,
}: SelectProps<TValue>) {
  const control = useFieldControl({ id });

  return (
    <BaseSelect.Root
      items={options}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => {
        if (next !== null) onValueChange?.(next);
      }}
      name={name}
      disabled={disabled}
    >
      <BaseSelect.Trigger
        {...control}
        className={cn(
          inputClasses,
          "flex cursor-pointer items-center justify-between gap-2 text-left",
          className,
        )}
      >
        <BaseSelect.Value
          placeholder={placeholder}
          className="data-placeholder:text-fg-subtle truncate"
        />
        <BaseSelect.Icon className="text-fg-subtle">
          <ChevronDown className="size-4" />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner
          className="z-50 outline-none"
          sideOffset={6}
          alignItemWithTrigger={false}
        >
          <BaseSelect.Popup className={cn(popupClasses, "min-w-(--anchor-width)")}>
            <BaseSelect.List className="max-h-(--available-height) overflow-y-auto">
              {options.map((option) => (
                <BaseSelect.Item
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  className={popupItemClasses}
                >
                  <BaseSelect.ItemText className="flex-1">
                    {option.label}
                  </BaseSelect.ItemText>
                  <BaseSelect.ItemIndicator>
                    <Check className="text-accent!" />
                  </BaseSelect.ItemIndicator>
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}
