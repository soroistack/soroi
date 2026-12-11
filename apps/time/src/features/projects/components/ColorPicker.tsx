import { cn } from "@soroi/ui";
import {
  PROJECT_COLOR_IDS,
  projectColor,
} from "~/features/projects/project-colors";

export function ColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (color: string) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Colour"
      className="flex flex-wrap gap-1.5"
    >
      {PROJECT_COLOR_IDS.map((id) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={value === id}
          aria-label={id}
          onClick={() => onChange(id)}
          className={cn(
            "size-5 cursor-pointer rounded-full ring-offset-2 ring-offset-[var(--surface)] transition",
            value === id ? "ring-fg ring-2" : "hover:scale-110",
          )}
          style={{ background: projectColor(id) }}
        />
      ))}
    </div>
  );
}
