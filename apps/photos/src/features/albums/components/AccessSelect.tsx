import type { ShareLevel } from "~/platform/router-types";
import { cn, inputClasses } from "@soroi/ui";

const LEVELS: { value: ShareLevel; label: string }[] = [
  { value: "none", label: "No access" },
  { value: "view", label: "Can look" },
  { value: "add", label: "Can add photos" },
];

export function AccessSelect({
  name,
  value,
  onChange,
}: {
  name: string;
  value: ShareLevel;
  onChange: (level: ShareLevel) => void;
}) {
  return (
    <select
      value={value}
      aria-label={`Access for ${name}`}
      onChange={(event) => onChange(event.target.value as ShareLevel)}
      className={cn(inputClasses, "h-9 w-40 shrink-0 cursor-pointer")}
    >
      {LEVELS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
