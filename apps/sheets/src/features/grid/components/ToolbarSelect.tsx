import type { CSSProperties } from "react";
import { cn } from "@soroi/ui";

// A native select, sized for the toolbar. Options get explicit colours, so a dark theme
// never shows light text on a light list.
export function ToolbarSelect({
  label,
  value,
  options,
  onChange,
  disabled,
  className,
}: {
  label: string;
  value: string;
  options: { value: string; label: string; style?: CSSProperties }[];
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <select
      aria-label={label}
      title={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      className={cn(
        "rounded-chip text-fg hover:not-disabled:bg-raised focus-visible:shadow-focus h-8 shrink-0 cursor-pointer truncate border-0 bg-transparent px-1.5 text-sm outline-none disabled:cursor-not-allowed disabled:opacity-40",
        className,
      )}
    >
      {options.map((option) => (
        <option
          key={option.value}
          value={option.value}
          style={option.style}
          className="bg-surface text-fg"
        >
          {option.label}
        </option>
      ))}
    </select>
  );
}
