import type { DemoCampaign } from "~/features/landing/demo-campaigns";
import { Button, cn } from "@soroi/ui";
import { Minus, Pause, Play, Plus } from "lucide-react";
import { costPerResult } from "~/features/campaigns/cost-per-result";
import { BUDGET_STEP, CURRENCY } from "~/features/landing/demo-campaigns";
import { formatMoney } from "~/features/money/money";
import { PlatformMark } from "~/features/platforms/components/PlatformMark";

export function DemoCampaignRow({
  campaign,
  onChange,
}: {
  campaign: DemoCampaign;
  onChange: (change: Partial<DemoCampaign>) => void;
}) {
  const running = campaign.status === "active";
  const { dailyBudget, name } = campaign;
  return (
    <li className="grid gap-x-6 gap-y-3 px-5 py-4 sm:grid-cols-[1fr_auto] sm:items-center sm:px-8">
      <div
        className={cn(
          "flex min-w-0 items-start gap-3 transition-opacity duration-150",
          !running && "opacity-50",
        )}
      >
        <PlatformMark platform={campaign.platform} className="mt-0.5" />
        <div className="min-w-0">
          <p className="font-medium">{name}</p>
          <p className="text-fg-muted text-sm">
            {campaign.kind} · {campaign.bookings} bookings,{" "}
            {costPerResult(campaign.spent, campaign.bookings, CURRENCY)} each
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Lower the daily budget of ${name}`}
          disabled={!running || dailyBudget <= BUDGET_STEP}
          onClick={() => onChange({ dailyBudget: dailyBudget - BUDGET_STEP })}
        >
          <Minus />
        </Button>
        <span
          className={cn(
            "w-24 text-center text-sm tabular-nums",
            !running && "text-fg-subtle",
          )}
        >
          {formatMoney(dailyBudget, CURRENCY, { whole: true })} a day
        </span>
        <Button
          size="sm"
          variant="ghost"
          aria-label={`Raise the daily budget of ${name}`}
          disabled={!running}
          onClick={() => onChange({ dailyBudget: dailyBudget + BUDGET_STEP })}
        >
          <Plus />
        </Button>
        <Button
          size="sm"
          variant={running ? "secondary" : "primary"}
          aria-label={`${running ? "Pause" : "Resume"} ${name}`}
          className="w-28 max-sm:ml-auto"
          onClick={() => onChange({ status: running ? "paused" : "active" })}
        >
          {running ? <Pause /> : <Play />}
          {running ? "Pause" : "Resume"}
        </Button>
      </div>
    </li>
  );
}
