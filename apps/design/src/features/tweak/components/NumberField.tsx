import { useState } from "react";
import { cn } from "~/ui/class-names";

// A small px input. Enter or leaving the field saves; arrows step by 4, Shift+arrows by 1.
export function NumberField({
  label,
  short,
  value,
  onCommit,
  className,
}: {
  label: string;
  // One or two characters in front of the value, like "T" for top.
  short: string;
  value: number;
  onCommit: (value: number) => void;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? String(Math.round(value * 10) / 10);

  function commit(text: string) {
    setDraft(null);
    const number = Number.parseFloat(text);
    if (Number.isFinite(number) && number !== value) onCommit(number);
  }

  return (
    <label
      className={cn(
        "bg-raised focus-within:bg-surface focus-within:shadow-focus rounded-chip flex h-7 min-w-0 items-center gap-1 px-1.5",
        className,
      )}
      title={label}
    >
      <span className="text-fg-subtle text-2xs min-w-3 shrink-0 text-center font-mono select-none">
        {short}
      </span>
      <input
        aria-label={label}
        inputMode="decimal"
        value={shown}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") commit(event.currentTarget.value);
          if (event.key === "Escape") setDraft(null);
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            const step =
              (event.shiftKey ? 1 : 4) * (event.key === "ArrowUp" ? 1 : -1);
            const base = Number.parseFloat(shown) || 0;
            onCommit(Math.max(0, base + step));
            setDraft(null);
          }
        }}
        className="text-caption w-full min-w-0 bg-transparent font-mono tabular-nums outline-none"
      />
    </label>
  );
}
