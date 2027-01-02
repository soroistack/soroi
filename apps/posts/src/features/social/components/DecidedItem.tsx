import type { SocialItemData } from "~/platform/router-types";
import { SocialMark } from "~/features/social/components/SocialMark";
import { formatRelative } from "~/ui/format-relative";

export function DecidedItem({ item }: { item: SocialItemData }) {
  const sent = item.status === "sent";
  return (
    <li className="flex items-start gap-3 px-5 py-3 text-sm">
      <SocialMark network={item.network} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <a
          href={item.sentUrl ?? item.url}
          target="_blank"
          rel="noreferrer"
          className="truncate font-medium hover:underline"
        >
          {item.title}
        </a>
        {sent && item.sentText ? (
          <p className="text-fg-muted max-w-prose break-words whitespace-pre-line">
            {item.sentText}
          </p>
        ) : null}
        <p className="text-fg-subtle text-caption">
          {item.brand}
          {sent && item.handle ? `, ${item.handle}` : ""}
        </p>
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
