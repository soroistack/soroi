import type { CampaignDetailData } from "~/platform/router-types";
import { Button } from "@soroi/ui";
import { Pause, Play } from "lucide-react";
import { ForecastNote } from "~/features/budget/components/ForecastNote";
import { useMonth } from "~/features/budget/components/use-month";
import { forecastEffect } from "~/features/budget/forecast-effect";
import { useCampaignChange } from "~/features/campaigns/components/use-campaign-change";

export function StatusControl({ data }: { data: CampaignDetailData }) {
  const month = useMonth();
  const { setStatus } = useCampaignChange();
  const running = data.campaign.status === "active";
  const effect = running
    ? null
    : forecastEffect(month, data.account.platform, data.campaign.dailyBudget);
  return (
    <div className="flex flex-col items-start gap-2 sm:items-end">
      <Button
        variant={running ? "secondary" : "primary"}
        disabled={setStatus.isPending}
        onClick={() =>
          setStatus.mutate({
            accountId: data.account.id,
            campaignId: data.campaign.id,
            status: running ? "paused" : "active",
          })
        }
      >
        {running ? <Pause /> : <Play />}
        {running ? "Pause" : "Resume"}
      </Button>
      {effect ? (
        <div className="sm:text-right">
          <ForecastNote effect={effect} currency={data.currency} />
        </div>
      ) : null}
    </div>
  );
}
