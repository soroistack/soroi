import type { AnyStatus } from "~/features/incidents/statuses";
import type { ShownState } from "~/features/monitors/states";
import { cn } from "@soroi/ui";
import { STATUS_LABELS } from "~/features/incidents/statuses";
import { StateDot } from "~/features/monitors/components/StateMark";

// A finished incident is calm. An open one shows its impact colour.
export function StatusLabel({
  kind,
  status,
  impact,
  className,
}: {
  kind: string;
  status: AnyStatus;
  impact: string;
  className?: string;
}) {
  const done = status === "resolved" || status === "completed";
  const state: ShownState = done
    ? "operational"
    : kind === "maintenance"
      ? "maintenance"
      : (impact as ShownState);
  return (
    <span
      className={cn(
        "text-caption inline-flex items-center gap-2 font-medium",
        className,
      )}
    >
      <StateDot state={state} />
      {STATUS_LABELS[status]}
    </span>
  );
}
