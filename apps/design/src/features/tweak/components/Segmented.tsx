import type { ReactNode } from "react";
import { cn } from "~/ui/class-names";

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T | null;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="bg-raised rounded-chip flex p-0.5"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          title={option.label}
          onClick={() => onChange(option.value)}
          className={cn(
            "text-2xs text-fg-muted hover:text-fg flex h-6 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1 rounded-sm px-1 transition-colors [&_svg]:size-3.5",
            value === option.value && "bg-surface text-fg shadow-panel",
          )}
        >
          {option.icon ?? option.label}
        </button>
      ))}
    </div>
  );
}
