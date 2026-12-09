import type { ResourceStatus } from "~/ui/resource-status";
import { cn } from "~/ui/class-names";
import { RESOURCE_STATUSES } from "~/ui/resource-status";
import { useT } from "~/features/i18n/use-t";

const DOT_CLASSES: Record<ResourceStatus, string> = {
  running: "bg-ion text-ion shadow-[0_0_8px_var(--color-ion)] status-ping",
  starting: "bg-flare text-flare status-pulse-fast",
  stopping: "bg-flare text-flare status-pulse-fast",
  off: "border border-fg-subtle bg-transparent text-fg-subtle",
  error: "bg-danger text-danger shadow-[0_0_8px_var(--color-danger)]",
  pending_approval: "bg-plasma text-plasma status-breathe",
};

const LABEL_CLASSES: Record<ResourceStatus, string> = {
  running: "text-ion",
  starting: "text-flare",
  stopping: "text-flare",
  off: "text-fg-subtle",
  error: "text-danger",
  pending_approval: "text-plasma",
};

interface StatusDotProps {
  status: ResourceStatus;
  // Shows the text label next to the dot. Without it, the label is screen-reader only.
  showLabel?: boolean;
  // Replaces the standard label with a more specific one, e.g. "Starting up".
  label?: string;
  className?: string;
}

export function StatusDot({
  status,
  showLabel = true,
  label,
  className,
}: StatusDotProps) {
  const t = useT();
  const text = label ?? t(RESOURCE_STATUSES[status].labelKey);
  return (
    <span
      className={cn("inline-flex items-center gap-2 text-sm", className)}
      role="status"
    >
      <span
        aria-hidden
        className={cn(
          "relative size-2 shrink-0 rounded-full",
          DOT_CLASSES[status],
        )}
      />
      <span className={cn(showLabel ? LABEL_CLASSES[status] : "sr-only")}>
        {text}
      </span>
    </span>
  );
}
