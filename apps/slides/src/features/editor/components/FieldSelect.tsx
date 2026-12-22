import { cn, inputClasses } from "@soroi/ui";

export function FieldSelect<T extends string | number>({
  name,
  label,
  value,
  options,
  onChange,
}: {
  name: string;
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-fg-muted text-caption font-medium">{label}</span>
      <select
        id={`field-${name}`}
        value={String(value)}
        onChange={(event) => {
          const picked = options.find(
            (option) => String(option.value) === event.target.value,
          );
          if (picked) onChange(picked.value);
        }}
        className={cn(
          inputClasses,
          "[&_option]:bg-raised [&_option]:text-fg h-9",
        )}
      >
        {options.map((option) => (
          <option key={String(option.value)} value={String(option.value)}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
