import { Combobox } from "@base-ui/react/combobox";
import { Check, ChevronDown } from "lucide-react";
import { popupClasses, popupItemClasses } from "../overlays/popup-classes";
import { cn } from "../theme/class-names";
import { useFieldControl } from "./field-context";
import { inputClasses } from "./input-classes";

export interface RelationOption {
  id: string;
  label: string;
  // Second line, e.g. an e-mail or a SKU.
  detail?: string;
}

interface RelationPickerProps {
  options: readonly RelationOption[];
  value: RelationOption | null;
  onValueChange: (value: RelationOption | null) => void;
  // For server search: called with the typed text. Pass the results back as options.
  onSearch?: (query: string) => void;
  placeholder?: string;
  emptyText?: string;
  id?: string;
  className?: string;
}

// Picks one related record, e.g. the customer of an order.
export function RelationPicker({
  options,
  value,
  onValueChange,
  onSearch,
  placeholder = "Search",
  emptyText = "No matches",
  id,
  className,
}: RelationPickerProps) {
  const control = useFieldControl({ id });

  return (
    <Combobox.Root
      items={options}
      value={value}
      onValueChange={(next) => onValueChange(next)}
      onInputValueChange={onSearch ? (text) => onSearch(text) : undefined}
      itemToStringLabel={(item) => item.label}
      isItemEqualToValue={(a, b) => a.id === b.id}
      // Server search already filters, so the list shows every option it gets.
      filter={onSearch ? null : undefined}
    >
      <div className={cn("relative", className)}>
        <Combobox.Input
          {...control}
          placeholder={placeholder}
          className={cn(inputClasses, "pr-9")}
        />
        <Combobox.Trigger
          aria-label="Show options"
          className="text-fg-subtle hover:text-fg absolute inset-y-0 right-0 grid w-9 cursor-pointer place-items-center"
        >
          <ChevronDown className="size-4" />
        </Combobox.Trigger>
      </div>
      <Combobox.Portal>
        <Combobox.Positioner className="z-50 outline-none" sideOffset={6}>
          <Combobox.Popup className={cn(popupClasses, "min-w-(--anchor-width)")}>
            <Combobox.Empty className="text-fg-subtle px-2.5 py-2 text-sm empty:hidden">
              {emptyText}
            </Combobox.Empty>
            <Combobox.List className="max-h-72 overflow-y-auto">
              {(item: RelationOption) => (
                <Combobox.Item
                  key={item.id}
                  value={item}
                  className={cn(popupItemClasses, "py-1.5")}
                >
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate">{item.label}</span>
                    {item.detail ? (
                      <span className="text-fg-muted truncate text-xs">
                        {item.detail}
                      </span>
                    ) : null}
                  </span>
                  <Combobox.ItemIndicator>
                    <Check className="text-accent!" />
                  </Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
