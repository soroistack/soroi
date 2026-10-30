import type { ResourceStatus } from "~/ui/resource-status";
import { StatusDot } from "~/ui/StatusDot";

type Health = "healthy" | "unhealthy" | "unknown";

const DOTS: Record<Health, { status: ResourceStatus; label: string }> = {
  healthy: { status: "running", label: "Healthy" },
  unhealthy: { status: "error", label: "Unhealthy" },
  unknown: { status: "starting", label: "Checking" },
};

export function HealthDot({ health }: { health: Health }) {
  const dot = DOTS[health];
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      <StatusDot status={dot.status} />
      <span className="text-fg-muted">{dot.label}</span>
    </span>
  );
}
