import { useRef } from "react";
import { Search } from "lucide-react";
import { cn } from "../class-names";
import { focusFindField } from "../shortcuts/find-shortcut";
import { useFindShortcut } from "../shortcuts/use-find-shortcut";
import { inputClasses } from "./input-classes";

/** A filter box for a list page. Ctrl+F (⌘F) focuses it, Esc clears it. */
export function ListFilter({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  useFindShortcut(() => focusFindField(input.current));
  return (
    <label className={cn("relative flex items-center sm:w-64", className)}>
      <span className="sr-only">{placeholder}</span>
      <Search className="text-fg-subtle pointer-events-none absolute left-3 size-4" />
      <input
        ref={input}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          onChange("");
          event.currentTarget.blur();
        }}
        placeholder={placeholder}
        className={cn(
          inputClasses,
          "h-9 pl-9 [&::-webkit-search-cancel-button]:appearance-none",
        )}
      />
    </label>
  );
}
