import type { ResourceStatus } from "~/ui/resource-status";
import { cn } from "~/ui/class-names";
import { StatusDot } from "~/ui/StatusDot";

// One running version of the app: what it is, how it does and what it answers.
export function VersionCard({
  number,
  title,
  dot,
  label,
  answer,
  className,
}: {
  number: number;
  title: string;
  dot: ResourceStatus;
  label: string;
  // What it says to the health check. A stopped version has none.
  answer?: string;
  className?: string;
}) {
  return (
    <div
      className={cn("rounded-panel flex flex-col gap-1 p-4 sm:px-5", className)}
    >
      <span className="flex items-baseline justify-between gap-2 font-mono">
        <span className="text-lg font-medium">#{number}</span>
        {answer ? (
          <span className="text-fg-muted text-xs">
            GET / <span className="text-fg">{answer}</span>
          </span>
        ) : null}
      </span>
      <span className="text-fg-muted line-clamp-2 text-sm">{title}</span>
      <StatusDot status={dot} label={label} className="mt-auto" />
    </div>
  );
}
