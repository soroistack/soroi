import { noAutofill } from "~/features/shell/look";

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
    <label className="focus-within:bg-accent/12 rounded-control flex items-center gap-2 px-3 transition-colors">
      <span className="text-fg-subtle w-11 shrink-0 text-sm">{label}</span>
      <input
        {...noAutofill}
        type="text"
        inputMode="email"
        autoCapitalize="none"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoFocus={autoFocus}
        className="h-10 w-full min-w-0 text-base outline-none"
      />
    </label>
  );
}
