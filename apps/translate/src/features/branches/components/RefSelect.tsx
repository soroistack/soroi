import { ChevronDown, GitBranch } from "lucide-react";
import { MAIN_BRANCH } from "~/features/branches/branches";
import { cn } from "~/ui/class-names";
import { inputClasses } from "~/ui/input-classes";

interface RefSelectProps {
  label: string;
  value: string;
  // Open branch names. Main comes first unless `noMain` is set.
  branches: string[];
  onChange: (value: string) => void;
  noMain?: boolean;
  id?: string;
  name?: string;
  className?: string;
}

export function RefSelect({
  label,
  value,
  branches,
  onChange,
  noMain,
  id,
  name,
  className,
}: RefSelectProps) {
  const options = noMain ? branches : [MAIN_BRANCH, ...branches];
  return (
    <div className={cn("relative shrink-0", className)}>
      <GitBranch
        className={cn(
          "pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2",
          value === MAIN_BRANCH ? "text-fg-subtle" : "text-plasma",
        )}
      />
      <select
        aria-label={label}
        id={id}
        name={name}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
        className={cn(
          inputClasses,
          "h-9 w-full cursor-pointer appearance-none pr-9 pl-9 font-mono",
        )}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      <ChevronDown className="text-fg-subtle pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2" />
    </div>
  );
}
