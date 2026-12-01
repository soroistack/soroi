import { cn, inputClasses } from "@soroi/ui";

export function ColorField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex items-center gap-3">
      <input
        type="color"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="border-line-strong size-9 shrink-0 cursor-pointer rounded-md border bg-transparent p-0.5"
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-fg-subtle text-2xs truncate">{hint}</span>
      </span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={`${label} hex`}
        maxLength={7}
        className={cn(inputClasses, "h-8 w-24 shrink-0 font-mono text-xs")}
      />
    </label>
  );
}
