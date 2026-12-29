import type { SocialItemData } from "~/platform/router-types";
import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, Check, X } from "lucide-react";
import { toast } from "sonner";
import { formatRelative } from "~/features/clock/relative";
import { SocialMark } from "~/features/social/components/SocialMark";
import {
  composeUrl,
  socialNetworkName,
  takesDrafts,
} from "~/features/social/network";
import { useTRPC } from "~/platform/trpc-client";

export function WaitingItem({ item }: { item: SocialItemData }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [text, setText] = useState(item.draft);
  const decide = useMutation(
    trpc.social.decide.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(),
      onError: (error) => {
        toast.error(error.message);
        void queryClient.invalidateQueries();
      },
    }),
  );
  const drafts = takesDrafts(item.network);
  const name = socialNetworkName[item.network];

  function open() {
    if (text.trim()) {
      void navigator.clipboard.writeText(text.trim());
      toast.success(`Copied. Paste it on ${name}.`);
    }
    window.open(item.url ?? composeUrl[item.network], "_blank", "noreferrer");
  }

  return (
    <li className="flex flex-col gap-3 px-5 py-4">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="flex items-start gap-2 font-medium">
          <SocialMark network={item.network} />
          <span className="min-w-0 break-words">{item.title}</span>
        </p>
        <p className="text-fg-muted text-sm">{item.why}</p>
        <p className="text-fg-subtle text-caption">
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
          {name} bans AI-written comments. Write this one yourself.
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          size="sm"
          variant="ghost"
          disabled={decide.isPending}
          onClick={() =>
            decide.mutate({ itemId: item.id, status: "skipped", text: "" })
          }
        >
          <X />
          Skip
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={decide.isPending}
          onClick={() =>
            decide.mutate({ itemId: item.id, status: "sent", text })
          }
        >
          <Check />I sent it
        </Button>
        <Button size="sm" variant="primary" onClick={open}>
          <ArrowUpRight />
          {drafts ? "Copy and open" : "Open"}
        </Button>
      </div>
    </li>
  );
}
