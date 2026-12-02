import type { AccessLevel } from "@soroi/mcp/apps";
import { ACCESS_LEVELS } from "@soroi/mcp/apps";
import { cn } from "~/ui/class-names";

const LABELS: Record<AccessLevel, string> = {
  off: "Off",
  read: "Read",
  write: "Read and change",
};

export function LevelPicker({
  name,
  label,
  value,
  disabled,
  onChange,
}: {
  name: string;
  label: string;
  value: AccessLevel | null;
  disabled?: boolean;
  onChange: (level: AccessLevel) => void;
}) {
  return (
    <fieldset
      disabled={disabled}
      className="rounded-control border-line bg-raised/40 inline-flex shrink-0 border p-0.5"
    >
      <legend className="sr-only">{label}</legend>
      {ACCESS_LEVELS.map((level) => (
        <label
          key={level}
          className={cn(
            "rounded-chip text-caption flex h-7 cursor-pointer items-center px-2.5 font-medium transition-colors select-none",
            "has-focus-visible:ring-accent/60 has-focus-visible:ring-2",
            value === level
              ? level === "off"
                ? "bg-raised text-fg"
                : "bg-accent/15 text-accent"
              : "text-fg-muted hover:text-fg",
          )}
        >
          <input
            type="radio"
            name={name}
            value={level}
            checked={value === level}
            onChange={() => onChange(level)}
            className="sr-only"
          />
          {LABELS[level]}
        </label>
      ))}
    </fieldset>
  );
}
