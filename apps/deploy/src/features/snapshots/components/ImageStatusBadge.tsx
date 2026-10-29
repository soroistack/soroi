import type { SnapshotRow } from "~/features/snapshots/snapshot-types";
import { Badge } from "~/ui/Badge";

const STATUSES = {
  available: { label: "Available", tone: "ion" },
  creating: { label: "Creating", tone: "flare" },
  unavailable: { label: "Unavailable", tone: "danger" },
} as const satisfies Record<SnapshotRow["status"], unknown>;

export function ImageStatusBadge({
  status,
}: {
  status: SnapshotRow["status"];
}) {
  const { label, tone } = STATUSES[status];
  return <Badge tone={tone}>{label}</Badge>;
}
