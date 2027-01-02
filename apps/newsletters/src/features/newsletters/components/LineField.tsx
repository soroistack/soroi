import { cn } from "@soroi/ui";

export function LineField({
  label,
  value,
  onChange,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  className: string;
}) {
  return (
    <textarea
      aria-label={label}
      placeholder={label}
      rows={1}
      maxLength={300}
      value={value}
      onChange={(event) => onChange(event.target.value.replaceAll("\n", " "))}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.preventDefault();
      }}
      className={cn(
        "placeholder:text-fg-subtle hover:bg-raised/70 focus:bg-raised rounded-chip -mx-2 field-sizing-content resize-none px-2 py-1 transition-colors outline-none",
        className,
      )}
    />
  );
}
