import { inspectorInput } from "~/features/editor/inspector-classes";
import { cn } from "~/ui/class-names";

// Commits on Enter or blur. Arrow keys step by 1, or by 10 with Shift.
export function NumberInput({
  label,
  value,
  onCommit,
  step = 1,
  min,
  placeholder,
  className,
}: {
  label: string;
  value: number | undefined;
  onCommit: (value: number) => void;
  step?: number;
  min?: number;
  placeholder?: string;
  className?: string;
}) {
  const shown =
    value === undefined ? "" : String(Math.round(value * 100) / 100);
  function commit(text: string) {
    const parsed = Number(text);
    if (text.trim() === "" || !Number.isFinite(parsed)) return;
    const next = min === undefined ? parsed : Math.max(min, parsed);
    if (next !== value) onCommit(next);
  }
  return (
    <label className={cn("relative flex items-center", className)}>
      <span className="text-2xs text-fg-subtle pointer-events-none absolute left-2 select-none">
        {label}
      </span>
      <input
        key={shown}
        defaultValue={shown}
        placeholder={placeholder}
        inputMode="decimal"
        aria-label={label}
        className={cn(inspectorInput, "pl-6")}
        onBlur={(event) => commit(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            const delta =
              (event.key === "ArrowUp" ? 1 : -1) *
              (event.shiftKey ? step * 10 : step);
            const base = Number(event.currentTarget.value) || 0;
            const next = Math.round((base + delta) * 100) / 100;
            event.currentTarget.value = String(next);
            commit(String(next));
          }
        }}
      />
    </label>
  );
}
