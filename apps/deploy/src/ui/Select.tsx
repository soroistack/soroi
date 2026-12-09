import { Select as BaseSelect } from "@base-ui/react/select";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";
import { popupClasses, popupItemClasses } from "~/ui/popup-classes";
import { useT } from "~/features/i18n/use-t";

interface SelectItem<TValue extends string> {
  value: TValue;
  label: string;
  // Small mono text at the right, e.g. a price or a location code.
  detail?: string;
  disabled?: boolean;
}

interface SelectProps<TValue extends string> {
  items: readonly SelectItem<TValue>[];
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
  items,
  value,
  defaultValue,
  onValueChange,
  placeholder,
  name,
  id,
  disabled,
  className,
}: SelectProps<TValue>) {
  const t = useT();
  return (
    <BaseSelect.Root
      items={items}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => {
        if (next !== null) onValueChange?.(next);
      }}
      name={name}
      id={id}
      disabled={disabled}
    >
      <BaseSelect.Trigger
        className={cn(
          inputClasses,
          "data-popup-open:border-ion/60 flex h-10 cursor-pointer items-center justify-between gap-2 text-left",
          className,
        )}
      >
        <BaseSelect.Value
          placeholder={placeholder ?? t("ui.select.select")}
          className="data-placeholder:text-fg-subtle truncate"
        />
        <BaseSelect.Icon className="text-fg-subtle">
          <ChevronsUpDown className="size-4" />
        </BaseSelect.Icon>
      </BaseSelect.Trigger>
      <BaseSelect.Portal>
        <BaseSelect.Positioner
          className="z-50 outline-none"
          sideOffset={6}
          alignItemWithTrigger={false}
        >
          <BaseSelect.Popup
            className={cn(popupClasses, "min-w-(--anchor-width)")}
          >
            <BaseSelect.List className="max-h-(--available-height) overflow-y-auto">
              {items.map((item) => (
                <BaseSelect.Item
                  key={item.value}
                  value={item.value}
                  disabled={item.disabled}
                  className={cn(popupItemClasses, "pr-2")}
                >
                  <BaseSelect.ItemIndicator className="text-ion">
                    <Check />
                  </BaseSelect.ItemIndicator>
                  <BaseSelect.ItemText className="in-data-selected:text-fg flex-1">
                    {item.label}
                  </BaseSelect.ItemText>
                  {item.detail ? (
                    <span className="text-fg-subtle font-mono text-xs">
                      {item.detail}
                    </span>
                  ) : null}
                </BaseSelect.Item>
              ))}
            </BaseSelect.List>
          </BaseSelect.Popup>
        </BaseSelect.Positioner>
      </BaseSelect.Portal>
    </BaseSelect.Root>
  );
}
