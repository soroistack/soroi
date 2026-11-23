import type { MRState } from "../app/types";
import { Icon } from "../ui/Icon";

const styles: Record<MRState, string> = {
  open: "border-add text-add",
  merged: "border-accent text-accent",
  closed: "border-del text-del",
};
const labels: Record<MRState, string> = { open: "Open", merged: "Merged", closed: "Closed" };

export function MRStateBadge({ state }: { state: MRState }) {
  return (
    <span className={`inline-flex h-6 shrink-0 items-center gap-1 rounded-md border px-2 text-xs font-medium ${styles[state]}`}>
      <Icon name="merge" className="size-3.5" />
      {labels[state]}
    </span>
  );
}
