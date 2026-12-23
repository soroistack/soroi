import type { CampaignItem } from "~/features/campaigns/server/service";
import { Link } from "@tanstack/react-router";
import { CampaignChip } from "~/features/campaigns/components/CampaignChip";
import { useMoment } from "~/features/clock/use-moment";

export function CampaignRow({ item }: { item: CampaignItem }) {
  const moment = useMoment();
  const { results } = item;
  return (
    <li>
      <Link
        to="/campaigns/$campaignId"
        params={{ campaignId: item.id }}
        className="hover:bg-raised/70 rounded-control grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 px-3 py-3 transition-colors sm:grid-cols-[1fr_12rem_6rem_7rem]"
      >
        <span className="truncate font-medium">
          {item.subject || "No subject yet"}
        </span>
        <span className="text-fg-muted order-3 text-sm tabular-nums sm:order-none">
          {results ? `${results.delivered} of ${results.total} delivered` : ""}
        </span>
        <span className="justify-self-end sm:justify-self-start">
          <CampaignChip status={item.status} />
        </span>
        <span className="text-caption text-fg-subtle order-4 text-right tabular-nums sm:order-none">
          {moment(item.startedAt ?? item.scheduledAt ?? item.updatedAt)}
        </span>
      </Link>
    </li>
  );
}
