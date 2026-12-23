import type { RecipientStatus } from "~/features/campaigns/campaign-status";
import type { RecipientItem } from "~/features/campaigns/server/service";
import type { ChipTone } from "~/ui/StatusChip";
import { StatusChip } from "~/ui/StatusChip";

const CHIPS: Record<RecipientStatus, [ChipTone, string]> = {
  waiting: ["quiet", "Waiting"],
  posting: ["quiet", "Waiting"],
  accepted: ["active", "On the way"],
  canceling: ["quiet", "Stopping"],
  skipped: ["quiet", "Not sent"],
  failed: ["bad", "Not sent"],
  delivered: ["good", "Delivered"],
  bounced: ["bad", "Bounced"],
  complained: ["bad", "Reported spam"],
};

export function RecipientRow({ item }: { item: RecipientItem }) {
  const [tone, label] = CHIPS[item.status];
  return (
    <li className="flex items-start justify-between gap-4 py-2 text-sm">
      <div className="min-w-0">
        <p className="truncate">{item.address}</p>
        {item.reason ? (
          <p className="text-fg-muted text-caption wrap-break-word">
            {item.reason}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-wrap justify-end gap-1.5">
        {item.unsubscribedAt ? (
          <StatusChip tone="quiet">Unsubscribed</StatusChip>
        ) : null}
        <StatusChip tone={tone}>{label}</StatusChip>
      </div>
    </li>
  );
}
