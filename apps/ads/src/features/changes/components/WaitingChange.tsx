import type { WaitingChange as WaitingChangeData } from "~/platform/router-types";
import { Button } from "@soroi/ui";
import { Check, X } from "lucide-react";
import { useMonth } from "~/features/budget/components/use-month";
import { changeText } from "~/features/changes/change-text";
import { ChangeMeta } from "~/features/changes/components/ChangeMeta";
import { ChangeTarget } from "~/features/changes/components/ChangeTarget";
import { useDecide } from "~/features/changes/components/use-decide";
import { PlatformMark } from "~/features/platforms/components/PlatformMark";

export function WaitingChange({ change }: { change: WaitingChangeData }) {
  const month = useMonth();
  const { approve, reject } = useDecide();
  const busy = approve.isPending || reject.isPending;
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="flex items-center gap-2 font-medium">
          {change.platform ? <PlatformMark platform={change.platform} /> : null}
          <ChangeTarget change={change} className="truncate" />
        </p>
        <p className="text-sm">
          {changeText(change.before, change.after, month.currency)}
        </p>
        <ChangeMeta change={change} showStatus={false} />
      </div>
      <div className="flex shrink-0 gap-2">
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => reject.mutate({ changeId: change.id })}
        >
          <X />
          Reject
        </Button>
        <Button
          size="sm"
          variant="primary"
          disabled={busy}
          onClick={() => approve.mutate({ changeId: change.id })}
        >
          <Check />
          Approve
        </Button>
      </div>
    </li>
  );
}
