import type { ItemStatus } from "~/features/social/social";
import type { SocialItemData } from "~/platform/router-types";
import { SocialMark } from "~/features/social/components/SocialMark";
import { socialNetworkName } from "~/features/social/network";
import { formatRelative } from "~/ui/format-relative";

const labels: Record<ItemStatus, string> = {
  waiting: "Waits in the Posts app",
  approved: "Waits for your last Enter",
  posting: "Posting now",
  sent: "Posted",
  failed: "Did not go out, see Social",
  skipped: "Skipped",
};

export function PublishedRow({ item }: { item: SocialItemData }) {
  return (
    <li className="flex items-center gap-3 px-5 py-3 text-sm">
      <SocialMark network={item.network} />
      <span className="min-w-0 flex-1 truncate font-medium">
        {item.handle ?? socialNetworkName[item.network]}
      </span>
      {item.sentUrl ? (
        <a
          href={item.sentUrl}
          target="_blank"
          rel="noreferrer"
          className="hover:text-accent transition-colors"
        >
          Open the post
        </a>
      ) : null}
      <span suppressHydrationWarning className="text-fg-subtle text-caption">
        {labels[item.status]},{" "}
        {formatRelative(item.decidedAt ?? item.createdAt, new Date())}
      </span>
    </li>
  );
}
