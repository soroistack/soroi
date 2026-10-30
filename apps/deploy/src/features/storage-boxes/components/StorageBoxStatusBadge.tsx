import type { StorageBoxRow } from "~/features/storage-boxes/storage-box-types";
import type { StatusTone } from "~/ui/resource-status";
import { Badge } from "~/ui/Badge";

const STATUSES: Record<
  StorageBoxRow["status"],
  { label: string; tone: StatusTone }
> = {
  active: { label: "Active", tone: "ion" },
  initializing: { label: "Initializing", tone: "flare" },
  locked: { label: "Locked", tone: "flare" },
};

export function StorageBoxStatusBadge({
  status,
}: {
  status: StorageBoxRow["status"];
}) {
  const entry = STATUSES[status];
  return <Badge tone={entry.tone}>{entry.label}</Badge>;
}
