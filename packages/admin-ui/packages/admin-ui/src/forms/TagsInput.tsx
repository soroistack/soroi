import { useState } from "react";
import { X } from "lucide-react";
import { cn } from "../theme/class-names";
import { useFieldControl } from "./field-context";

interface TagsInputProps {
  value: readonly string[];
  onValueChange: (tags: string[]) => void;
  placeholder?: string;
  id?: string;
  className?: string;
}

// Enter or comma adds a tag. Backspace in an empty input removes the last one.
export function TagsInput({
  value,
  onValueChange,
  placeholder = "Add tag",
  id,
  className,
}: TagsInputProps) {
  const [draft, setDraft] = useState("");
  const control = useFieldControl({ id });

  function add() {
    const tag = draft.trim();
    if (tag && !value.includes(tag)) onValueChange([...value, tag]);
    setDraft("");
  }

  return (
    <div
      className={cn(
        "border-line-strong bg-surface rounded-control focus-within:border-accent flex min-h-9 flex-wrap items-center gap-1.5 border px-2 py-1.5 focus-within:shadow-[0_0_0_3px_var(--color-accent-soft)]",
        className,
      )}
    >
      {value.map((tag) => (
        <span
          key={tag}
          className="bg-muted rounded-chip flex h-6 items-center gap-1 pr-1 pl-2 text-xs"
        >
          {tag}
          <button
            type="button"
            aria-label={`Remove ${tag}`}
            onClick={() => onValueChange(value.filter((item) => item !== tag))}
            className="text-fg-subtle hover:text-fg cursor-pointer"
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        {...control}
        value={draft}
        placeholder={value.length ? undefined : placeholder}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={add}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === ",") {
            event.preventDefault();
            add();
          } else if (event.key === "Backspace" && !draft && value.length) {
            onValueChange(value.slice(0, -1));
          }
        }}
        className="placeholder:text-fg-subtle min-w-24 flex-1 bg-transparent px-1 text-sm outline-none"
      />
    </div>
  );
}
