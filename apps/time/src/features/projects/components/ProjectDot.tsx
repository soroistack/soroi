import { cn } from "@soroi/ui";
import { projectColor } from "~/features/projects/project-colors";

export function ProjectDot({
  color,
  className,
}: {
  color: string | null | undefined;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn("size-2.5 shrink-0 rounded-full", className)}
      style={{
        background: color ? projectColor(color) : "transparent",
        boxShadow: color ? undefined : "inset 0 0 0 1.5px var(--fg-subtle)",
      }}
    />
  );
}
