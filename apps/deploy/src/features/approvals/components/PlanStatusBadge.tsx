import type { PlanStatus } from "~/features/operations/operations";
import type { StatusTone } from "~/ui/resource-status";
import { Badge } from "~/ui/Badge";
import { StatusDot } from "~/ui/StatusDot";

const STATUS: Record<
  Exclude<PlanStatus, "pending">,
  { label: string; tone: StatusTone }
> = {
  approved: { label: "Approved", tone: "ion" },
  executing: { label: "Running", tone: "flare" },
  executed: { label: "Done", tone: "ion" },
  rejected: { label: "Rejected", tone: "neutral" },
  failed: { label: "Failed", tone: "danger" },
  expired: { label: "Expired", tone: "neutral" },
};

export function PlanStatusBadge({ status }: { status: PlanStatus }) {
  if (status === "pending") return <StatusDot status="pending_approval" />;
  const { label, tone } = STATUS[status];
  return <Badge tone={tone}>{label}</Badge>;
}
