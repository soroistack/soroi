import { Combobox as BaseCombobox } from "@base-ui/react/combobox";
import { Check, ChevronsUpDown } from "lucide-react";
import { useT } from "~/features/i18n/use-t";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";
import { popupClasses, popupItemClasses } from "~/ui/popup-classes";

interface ComboboxItem<TValue extends string> {
  value: TValue;
  label: string;
  // Small mono text at the right, e.g. "private".
  detail?: string;
}

interface ComboboxProps<TValue extends string> {
  items: readonly ComboboxItem<TValue>[];
  value?: TValue | null;
  onValueChange?: (value: TValue) => void;
  placeholder?: string;
  emptyText?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
}

// A select the person can type into to filter long lists, such as repositories.
export function Combobox<TValue extends string>({
  items,
  value,
  onValueChange,
  placeholder,
  emptyText,
  id,
  disabled,
  className,
}: ComboboxProps<TValue>) {
  const t = useT();
  const selected = items.find((item) => item.value === value) ?? null;
  return (
    <BaseCombobox.Root
      items={items}
      value={selected}
      onValueChange={(next) => {
        if (next) onValueChange?.(next.value);
      }}
      itemToStringLabel={(item) => item.label}
      isItemEqualToValue={(a, b) => a.value === b.value}
      disabled={disabled}
    >
      <div className={cn("relative", className)}>
        <BaseCombobox.Input
          id={id}
          placeholder={placeholder ?? t("ui.combobox.search")}
          className={cn(inputClasses, "h-10 pr-9")}
        />
        <BaseCombobox.Trigger
          aria-label={t("ui.combobox.showAll")}
          className="text-fg-subtle hover:text-fg absolute inset-y-0 right-0 grid w-9 cursor-pointer place-items-center"
        >
          <ChevronsUpDown className="size-4" />
        </BaseCombobox.Trigger>
      </div>
      <BaseCombobox.Portal>
        <BaseCombobox.Positioner className="z-50 outline-none" sideOffset={6}>
          <BaseCombobox.Popup
            className={cn(popupClasses, "min-w-(--anchor-width)")}
          >
            <BaseCombobox.Empty className="text-fg-subtle px-2 py-1.5 text-sm empty:hidden">
              {emptyText ?? t("ui.combobox.noMatches")}
            </BaseCombobox.Empty>
            <BaseCombobox.List className="max-h-(--available-height) overflow-y-auto">
              {(item: ComboboxItem<TValue>) => (
                <BaseCombobox.Item
                  key={item.value}
                  value={item}
                  className={cn(popupItemClasses, "pr-2")}
                >
                  <BaseCombobox.ItemIndicator className="text-ion">
                    <Check />
                  </BaseCombobox.ItemIndicator>
                  <span className="in-data-selected:text-fg flex-1 truncate">
                    {item.label}
                  </span>
                  {item.detail ? (
                    <span className="text-fg-subtle font-mono text-xs">
                      {item.detail}
                    </span>
                  ) : null}
                </BaseCombobox.Item>
              )}
            </BaseCombobox.List>
          </BaseCombobox.Popup>
        </BaseCombobox.Positioner>
      </BaseCombobox.Portal>
    </BaseCombobox.Root>
  );
}
