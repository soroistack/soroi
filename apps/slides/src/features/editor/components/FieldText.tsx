import { cn, inputClasses } from "@soroi/ui";

/** One text value. `rows` makes it a text area. */
export function FieldText({
  name,
  label,
  value,
  onChange,
  rows,
  placeholder,
  maxLength = 400,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows?: number;
  placeholder?: string;
  maxLength?: number;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-fg-muted text-caption font-medium">{label}</span>
      {rows ? (
        <textarea
          id={`field-${name}`}
          value={value}
          rows={rows}
          maxLength={maxLength}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          className={cn(inputClasses, "resize-y py-2")}
        />
      ) : (
        <input
          id={`field-${name}`}
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          className={cn(inputClasses, "h-9")}
        />
      )}
    </label>
  );
}
