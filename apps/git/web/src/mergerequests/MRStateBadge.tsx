import type { MRState } from "../app/types";
import { Badge, type BadgeTone } from "../ui/Badge";
import { Icon } from "../ui/Icon";

const tones: Record<MRState, BadgeTone> = { open: "ion", merged: "plasma", closed: "danger" };
const labels: Record<MRState, string> = { open: "Open", merged: "Merged", closed: "Closed" };

export function MRStateBadge({ state }: { state: MRState }) {
  return (
    <Badge tone={tones[state]}>
      <Icon name="merge" className="size-3.5" />
      {labels[state]}
    </Badge>
  );
}
