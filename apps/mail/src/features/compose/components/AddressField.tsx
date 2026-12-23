import { cn, inputClasses } from "@soroi/ui";

export function AddressField({
  label,
  value,
  onChange,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoFocus?: boolean;
}) {
  return (
    <label className="flex items-center gap-2">
      <span className="text-fg-subtle w-9 shrink-0 text-sm">{label}</span>
      <input
        type="text"
        inputMode="email"
        autoCapitalize="none"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoFocus={autoFocus}
        className={cn(inputClasses, "h-9")}
      />
    </label>
  );
}
