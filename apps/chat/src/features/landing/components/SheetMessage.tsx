import type { ReactNode } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { SmilePlus } from "lucide-react";
import { EmojiPopover } from "~/features/emojis/components/EmojiPopover";
import { ReactionBar } from "~/features/emojis/components/ReactionBar";
import { useReaction } from "~/features/emojis/components/use-reaction";
import { SECTIONS } from "~/features/landing/demo-messages";
import { useTRPC } from "~/platform/trpc-client";

// The avatar and the reactions of a MessageSheet. The sections are replies in one thread, so
// a visitor can react to each of them.
export function SheetMessage({
  id,
  avatar,
}: {
  id: string;
  avatar: ReactNode;
}) {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.messages.thread.queryOptions({ rootId: SECTIONS }),
  );
  const message = data.replies.find((reply) => reply.id === id)!;
  const react = useReaction(message);
  return (
    <>
      <span className="chat-avatar">{avatar}</span>
      <div className="chat-reactions rounded-control bg-surface shadow-menu p-1">
        {message.reactions.length ? (
          <ReactionBar message={message} />
        ) : (
          <EmojiPopover
            label="Add reaction"
            onPick={(choice) => react(choice.emoji, true)}
            className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid h-7 w-8 cursor-pointer place-items-center transition-colors"
          >
            <SmilePlus className="size-4" />
          </EmojiPopover>
        )}
      </div>
    </>
  );
}
