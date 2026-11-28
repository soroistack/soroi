import type { ContrastLevel } from "~/features/dev-mode/specs";
import { cn } from "~/ui/class-names";

export function ContrastBadge({
  ratio,
  level,
}: {
  ratio: number;
  level: ContrastLevel;
}) {
  return (
    <span
      className={cn(
        "text-2xs inline-flex h-5 shrink-0 items-center gap-1 rounded-md px-1.5 font-mono font-medium tabular-nums",
        level === "Fails"
          ? "bg-del-bg text-del"
          : level === "AA large"
            ? "bg-warn/15 text-warn"
            : "bg-add-bg text-add",
      )}
    >
      {level} {ratio.toFixed(2)}:1
    </span>
  );
}
