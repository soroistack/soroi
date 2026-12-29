import type { SocialItemData } from "~/platform/router-types";
import { Button } from "@soroi/ui";
import { X } from "lucide-react";
import { ItemPicture } from "~/features/social/components/ItemPicture";
import { SocialMark } from "~/features/social/components/SocialMark";
import { useItemActions } from "~/features/social/components/use-item-actions";
import { socialNetworkName } from "~/features/social/network";
import { formatRelative } from "~/ui/format-relative";

export function WaitingItem({ item }: { item: SocialItemData }) {
  const { skip, busy } = useItemActions();
  const name = socialNetworkName[item.network];
  const text = item.sentText ?? item.draft;
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
      <ItemPicture pictureId={item.pictureId} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex items-start gap-2 font-medium">
          <SocialMark network={item.network} />
          {item.url ? (
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="min-w-0 break-words hover:underline"
            >
              {item.title}
            </a>
          ) : (
            <span className="min-w-0 break-words">{item.title}</span>
          )}
        </p>
        {item.kind === "reply" || !item.pictureId ? (
          <p className="text-fg-muted text-sm">{item.why}</p>
        ) : null}
        {text ? (
          <p className="mt-2 max-w-prose text-sm break-words whitespace-pre-line">
            {text}
          </p>
        ) : null}
        {item.error ? (
          <p className="text-danger text-sm">{item.error}</p>
        ) : null}
        <p suppressHydrationWarning className="text-fg-subtle text-caption">
          {item.kind === "post" ? `New post for ${name}` : name}
          {item.handle ? `, ${item.handle}` : ""} ·{" "}
          {formatRelative(item.createdAt, new Date())}
        </p>
      </div>
      <Button
        size="sm"
        variant="ghost"
        disabled={busy}
        className="shrink-0"
        onClick={() => skip.mutate({ itemId: item.id })}
      >
        <X />
        Skip
      </Button>
    </li>
  );
}
