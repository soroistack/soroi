import type { EventKind } from "~/features/issues/activity";
import { foldSummary } from "~/features/issues/activity";
import { Icon } from "~/ui/Icon";

export function HiddenEvents({
  kinds,
  onShow,
}: {
  kinds: EventKind[];
  onShow: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onShow}
        className="text-fg-subtle hover:text-fg-muted flex cursor-pointer items-center gap-3 text-left text-xs"
      >
        <span className="grid h-5 w-7 shrink-0 place-items-center">
          <Icon name="chevron" className="size-3.5" />
        </span>
        Show {kinds.length} events: {foldSummary(kinds)}
      </button>
    </li>
  );
}
