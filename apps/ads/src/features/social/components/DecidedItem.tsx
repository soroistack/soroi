import type { SocialItemData } from "~/platform/router-types";
import { formatRelative } from "~/features/clock/relative";
import { SocialMark } from "~/features/social/components/SocialMark";

export function DecidedItem({ item }: { item: SocialItemData }) {
  const address = item.sentUrl ?? item.url;
  return (
    <li className="flex items-center gap-3 px-5 py-3 text-sm">
      <SocialMark network={item.network} />
      {address ? (
        <a
          href={address}
          target="_blank"
          rel="noreferrer"
          className="min-w-0 flex-1 truncate font-medium hover:underline"
        >
          {item.title}
        </a>
      ) : (
        <span className="min-w-0 flex-1 truncate font-medium">
          {item.title}
        </span>
      )}
      <span
        suppressHydrationWarning
        className="text-fg-subtle text-caption shrink-0"
      >
        {item.status === "sent" ? "Sent" : "Skipped"}
        {item.decidedAt ? ` ${formatRelative(item.decidedAt)}` : ""}
      </span>
    </li>
  );
}
