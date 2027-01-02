import { inputClasses } from "@soroi/ui";

export function KeyField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-caption font-medium">{label}</span>
      <input
        className={`${inputClasses} h-10 font-mono`}
        type="password"
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={200}
      />
    </label>
  );
}
