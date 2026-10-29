import type { VolumeRow } from "~/features/volumes/volume-types";
import { Badge } from "~/ui/Badge";

const LABELS: Record<VolumeRow["status"], string> = {
  available: "Available",
  creating: "Creating",
};

export function VolumeStatusBadge({ status }: { status: VolumeRow["status"] }) {
  return (
    <Badge tone={status === "available" ? "ion" : "flare"}>
      {LABELS[status]}
    </Badge>
  );
}
