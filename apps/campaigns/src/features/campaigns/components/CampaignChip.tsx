import type { CampaignStatus } from "~/features/campaigns/campaign-status";
import type { ChipTone } from "~/ui/StatusChip";
import { CAMPAIGN_LABELS } from "~/features/campaigns/campaign-status";
import { StatusChip } from "~/ui/StatusChip";

const TONES: Record<CampaignStatus, ChipTone> = {
  draft: "quiet",
  scheduled: "active",
  sending: "active",
  paused: "bad",
  sent: "good",
};

export function CampaignChip({ status }: { status: CampaignStatus }) {
  return (
    <StatusChip tone={TONES[status]}>{CAMPAIGN_LABELS[status]}</StatusChip>
  );
}
