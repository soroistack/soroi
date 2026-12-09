import type { MessageKey } from "~/features/i18n/messages";
import type { PlanStatus } from "~/features/operations/operations";
import type { StatusTone } from "~/ui/resource-status";
import { Badge } from "~/ui/Badge";
import { StatusDot } from "~/ui/StatusDot";
import { useT } from "~/features/i18n/use-t";

const STATUS: Record<
  Exclude<PlanStatus, "pending">,
  { labelKey: MessageKey; tone: StatusTone }
> = {
  approved: { labelKey: "approvals.planStatus.approved", tone: "ion" },
  executing: { labelKey: "approvals.planStatus.running", tone: "flare" },
  executed: { labelKey: "approvals.planStatus.done", tone: "ion" },
  rejected: { labelKey: "approvals.planStatus.rejected", tone: "neutral" },
  failed: { labelKey: "approvals.planStatus.failed", tone: "danger" },
  expired: { labelKey: "approvals.planStatus.expired", tone: "neutral" },
};

export function PlanStatusBadge({ status }: { status: PlanStatus }) {
  const t = useT();
  if (status === "pending") return <StatusDot status="pending_approval" />;
  const { labelKey, tone } = STATUS[status];
  return <Badge tone={tone}>{t(labelKey)}</Badge>;
}
