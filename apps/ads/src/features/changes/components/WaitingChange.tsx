import type { WaitingChange as WaitingChangeData } from "~/platform/router-types";
import { Button } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { Check, X } from "lucide-react";
import { ForecastNote } from "~/features/budget/components/ForecastNote";
import { useMonth } from "~/features/budget/components/use-month";
import { forecastEffect } from "~/features/budget/forecast-effect";
import { changeText, dailyDelta } from "~/features/changes/change-text";
import { ChangeMeta } from "~/features/changes/components/ChangeMeta";
import { useDecide } from "~/features/changes/components/use-decide";
import { PlatformMark } from "~/features/platforms/components/PlatformMark";

export function WaitingChange({ change }: { change: WaitingChangeData }) {
  const month = useMonth();
  const { approve, reject } = useDecide();
  const busy = approve.isPending || reject.isPending;
  const effect =
    change.platform && change.campaign
      ? forecastEffect(
          month,
          change.platform,
          dailyDelta(change.before, change.after, change.campaign),
        )
      : null;
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="flex items-center gap-2 font-medium">
          {change.platform ? <PlatformMark platform={change.platform} /> : null}
          <Link
            to="/c/$accountId/$campaignId"
            params={{
              accountId: change.accountId,
              campaignId: change.campaignId,
            }}
            className="hover:text-accent truncate"
          >
            {change.campaignName}
          </Link>
        </p>
        <p className="text-sm">
          {changeText(change.before, change.after, month.currency)}
        </p>
        {change.reason ? (
          <p className="text-fg-muted text-sm">“{change.reason}”</p>
        ) : null}
        {effect ? (
          <ForecastNote effect={effect} currency={month.currency} />
        ) : null}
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
