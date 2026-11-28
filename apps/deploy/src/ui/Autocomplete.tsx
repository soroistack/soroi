import { Autocomplete as BaseAutocomplete } from "@base-ui/react/autocomplete";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";
import { popupClasses, popupItemClasses } from "~/ui/popup-classes";

interface Suggestion {
  value: string;
  // Small text at the right, e.g. what usually uses the value.
  detail?: string;
}

interface AutocompleteProps {
  suggestions: readonly Suggestion[];
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  inputMode?: "numeric" | "text";
  mono?: boolean;
  id?: string;
  className?: string;
}

// A text input with quick picks. The person can still type any value.
export function Autocomplete({
  suggestions,
  value,
  onValueChange,
  placeholder,
  inputMode,
  mono,
  id,
  className,
}: AutocompleteProps) {
  return (
    <BaseAutocomplete.Root
      items={suggestions}
      value={value}
      onValueChange={onValueChange}
      itemToStringValue={(item) => item.value}
      filter={null}
      openOnInputClick
    >
      <BaseAutocomplete.Input
        id={id}
        placeholder={placeholder}
        inputMode={inputMode}
        className={cn(inputClasses, "h-10", mono && "font-mono", className)}
      />
      <BaseAutocomplete.Portal>
        <BaseAutocomplete.Positioner
          className="z-50 outline-none"
          sideOffset={6}
        >
          <BaseAutocomplete.Popup
            className={cn(popupClasses, "min-w-(--anchor-width)")}
          >
            <BaseAutocomplete.List className="max-h-(--available-height) overflow-y-auto">
              {(item: Suggestion) => (
                <BaseAutocomplete.Item
                  key={item.value}
                  value={item}
                  className={cn(popupItemClasses, "pr-2")}
                >
                  <span className="text-fg flex-1 font-mono">{item.value}</span>
                  {item.detail ? (
                    <span className="text-fg-subtle text-xs">
                      {item.detail}
                    </span>
                  ) : null}
                </BaseAutocomplete.Item>
              )}
            </BaseAutocomplete.List>
          </BaseAutocomplete.Popup>
        </BaseAutocomplete.Positioner>
      </BaseAutocomplete.Portal>
    </BaseAutocomplete.Root>
  );
}
