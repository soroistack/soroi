import type { OutgoingItemData } from "~/platform/router-types";
import { Button } from "@soroi/ui";
import { ItemPicture } from "~/features/social/components/ItemPicture";
import { SocialMark } from "~/features/social/components/SocialMark";
import { useItemActions } from "~/features/social/components/use-item-actions";
import { socialNetworkName } from "~/features/social/network";

export function OutgoingItem({ item }: { item: OutgoingItemData }) {
  const { markSent, reopen, busy } = useItemActions();
  const name = socialNetworkName[item.network];
  const unclear = item.status === "failed" || item.stopped;
  return (
    <li className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
      <ItemPicture pictureId={item.pictureId} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex items-start gap-2 font-medium">
          <SocialMark network={item.network} />
          <span className="min-w-0 break-words">{item.title}</span>
        </p>
        <p className="text-fg-muted line-clamp-3 text-sm whitespace-pre-line">
          {item.sentText}
        </p>
        {unclear ? (
          <p className="text-danger text-sm">
            {item.error ?? "The app stopped while it was posting."} Look on{" "}
            {name} before you try again.
          </p>
        ) : (
          <p className="text-fg-subtle text-caption">
            {item.status === "posting"
              ? `Posting on ${name} now`
              : "Goes out when you press Enter in the Posts app"}
          </p>
        )}
      </div>
      {item.status === "posting" && !unclear ? null : (
        <div className="flex shrink-0 gap-2">
          {unclear ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => markSent.mutate({ itemId: item.id })}
            >
              It was posted
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => reopen.mutate({ itemId: item.id })}
          >
            {unclear ? "Try again" : "Take back"}
          </Button>
        </div>
      )}
    </li>
  );
}
