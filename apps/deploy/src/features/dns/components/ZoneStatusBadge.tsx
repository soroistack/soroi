import type { ZoneStatus } from "~/features/dns/dns";
import type { StatusTone } from "~/ui/resource-status";
import { Badge } from "~/ui/Badge";

const STATUSES: Record<ZoneStatus, { label: string; tone: StatusTone }> = {
  active: { label: "Active", tone: "ion" },
  pending_delegation: { label: "Pending delegation", tone: "flare" },
  updating: { label: "Updating", tone: "flare" },
  error: { label: "Error", tone: "danger" },
};

export function ZoneStatusBadge({ status }: { status: ZoneStatus }) {
  const entry = STATUSES[status];
  return <Badge tone={entry.tone}>{entry.label}</Badge>;
}
