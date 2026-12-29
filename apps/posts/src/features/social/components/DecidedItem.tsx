import type { SocialItemData } from "~/platform/router-types";
import { ItemPicture } from "~/features/social/components/ItemPicture";
import { SocialMark } from "~/features/social/components/SocialMark";
import { formatRelative } from "~/ui/format-relative";

export function DecidedItem({ item }: { item: SocialItemData }) {
  const address = item.sentUrl ?? item.url;
  const sent = item.status === "sent";
  return (
    <li className="flex items-start gap-3 px-5 py-3 text-sm">
      <SocialMark network={item.network} />
      <ItemPicture pictureId={item.pictureId} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {address ? (
          <a
            href={address}
            target="_blank"
            rel="noreferrer"
            className="truncate font-medium hover:underline"
          >
            {item.title}
          </a>
        ) : (
          <span className="truncate font-medium">{item.title}</span>
        )}
        {sent && item.sentText ? (
          <p className="text-fg-muted max-w-prose break-words whitespace-pre-line">
            {item.sentText}
          </p>
        ) : null}
      </div>
      <span
        suppressHydrationWarning
        className="text-fg-subtle text-caption shrink-0"
      >
        {sent ? "Posted" : "Skipped"}
        {item.decidedAt ? ` ${formatRelative(item.decidedAt, new Date())}` : ""}
      </span>
    </li>
  );
}
