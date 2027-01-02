import { cn } from "@soroi/ui";

export function DemoChoice({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: { value: number; text: string }[];
  value: number;
  onPick: (value: number) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div className="bg-raised rounded-control flex w-fit p-1">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            onClick={() => onPick(option.value)}
            className={cn(
              "rounded-chip min-h-10 cursor-pointer px-4 text-sm font-medium tabular-nums transition-colors duration-150",
              option.value === value
                ? "bg-surface text-fg shadow-highlight"
                : "text-fg-muted hover:text-fg",
            )}
          >
            {option.text}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
