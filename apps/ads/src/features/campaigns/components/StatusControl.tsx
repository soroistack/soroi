import type { CampaignDetailData } from "~/platform/router-types";
import { Button } from "@soroi/ui";
import { Pause, Play } from "lucide-react";
import { useCampaignChange } from "~/features/campaigns/components/use-campaign-change";

export function StatusControl({ data }: { data: CampaignDetailData }) {
  const { setStatus } = useCampaignChange();
  const running = data.campaign.status === "active";
  return (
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
  );
}
