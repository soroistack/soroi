import type { MrState } from "~/features/merge-requests/merge-requests";
import type { BadgeTone } from "~/ui/Badge";
import { Badge } from "~/ui/Badge";
import { Icon } from "~/ui/Icon";

const tones: Record<MrState, BadgeTone> = {
  open: "ion",
  merged: "plasma",
  closed: "danger",
};
const labels: Record<MrState, string> = {
  open: "Open",
  merged: "Merged",
  closed: "Closed",
};

export function MrStateBadge({ state }: { state: MrState }) {
  return (
    <Badge tone={tones[state]}>
      <Icon name="merge" className="size-3.5" />
      {labels[state]}
    </Badge>
  );
}
