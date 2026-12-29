import type { SocialItemData } from "~/platform/router-types";
import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { Check, X } from "lucide-react";
import { formatRelative } from "~/features/clock/relative";
import { SocialMark } from "~/features/social/components/SocialMark";
import { useItemActions } from "~/features/social/components/use-item-actions";
import { socialNetworkName, takesDrafts } from "~/features/social/network";

export function WaitingItem({ item }: { item: SocialItemData }) {
  const { approve, skip, markSent, busy } = useItemActions();
  const [text, setText] = useState(item.sentText ?? item.draft);
  const drafts = takesDrafts(item.network);
  const name = socialNetworkName[item.network];
  return (
    <li className="flex flex-col gap-3 px-5 py-4">
      <div className="flex min-w-0 flex-col gap-1">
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
        <p className="text-fg-muted text-sm">{item.why}</p>
        <p suppressHydrationWarning className="text-fg-subtle text-caption">
          {item.kind === "post" ? `New post for ${name}` : name} ·{" "}
          {formatRelative(item.createdAt)}
        </p>
      </div>
      {drafts ? (
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label={`Text for ${item.title}`}
          className={cn(
            inputClasses,
            "field-sizing-content min-h-20 resize-none py-2.5 text-sm",
          )}
        />
      ) : (
        <p className="text-fg-muted text-sm">
          {name} bans AI-written comments. Open the thread and write this one
          yourself.
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => skip.mutate({ itemId: item.id })}
        >
          <X />
          Skip
        </Button>
        {drafts ? (
          <Button
            size="sm"
            variant="primary"
            disabled={busy || text.trim() === ""}
            onClick={() => approve.mutate({ itemId: item.id, text })}
          >
            <Check />
            Approve
          </Button>
        ) : (
          <Button
            size="sm"
            disabled={busy}
            onClick={() => markSent.mutate({ itemId: item.id })}
          >
            <Check />I sent it
          </Button>
        )}
      </div>
    </li>
  );
}
