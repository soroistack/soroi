import type { AccessLevel } from "~/features/calendars/access";
import { cn, inputClasses } from "@soroi/ui";
import { ACCESS_LEVELS, accessLabels } from "~/features/calendars/access";

export function AccessSelect({
  value,
  label,
  onChange,
}: {
  value: AccessLevel;
  label: string;
  onChange: (level: AccessLevel) => void;
}) {
  return (
    <select
      value={value}
      aria-label={label}
      onChange={(event) => onChange(event.target.value as AccessLevel)}
      className={cn(inputClasses, "h-9 w-40 shrink-0 cursor-pointer")}
    >
      {ACCESS_LEVELS.map((level) => (
        <option key={level} value={level}>
          {accessLabels[level]}
        </option>
      ))}
    </select>
  );
}
