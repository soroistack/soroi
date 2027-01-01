import type { MessageView } from "~/features/messages/server/service";
import { useState } from "react";
import { cn } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Reply, SmilePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { EmojiPopover } from "~/features/emojis/components/EmojiPopover";
import { useReaction } from "~/features/emojis/components/use-reaction";
import { gifOf } from "~/features/gifs/gif-message";
import { useTRPC } from "~/platform/trpc-client";

const actionClass =
  "text-fg-subtle hover:text-fg hover:bg-raised rounded-control grid size-8 cursor-pointer place-items-center transition-colors";

export function BubbleActions({
  message,
  mine,
  onReply,
  onEdit,
}: {
  message: MessageView;
  mine: boolean;
  onReply: () => void;
  onEdit: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const react = useReaction(message);
  const [armed, setArmed] = useState(false);
  const remove = useMutation(
    trpc.personal.messages.delete.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries(
          trpc.personal.messages.list.infiniteQueryFilter({
            channelId: message.channelId,
          }),
        ),
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <div
      className={cn(
        "absolute -top-5 z-10 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 lg:top-0",
        mine ? "right-2 lg:right-full lg:pr-2" : "left-2 lg:left-full lg:pl-2",
      )}
      onMouseLeave={() => setArmed(false)}
    >
      <div className="rounded-control bg-surface shadow-menu flex">
        <button
          type="button"
          aria-label="Reply"
          title="Reply"
          onClick={onReply}
          className={actionClass}
        >
          <Reply className="size-4" />
        </button>
        <EmojiPopover
          label="Add reaction"
          onPick={(choice) => react(choice.emoji, true)}
          className={actionClass}
        >
          <SmilePlus className="size-4" />
        </EmojiPopover>
        {mine && !gifOf(message.body) && !message.call ? (
          <button
            type="button"
            aria-label="Edit"
            title="Edit"
            onClick={onEdit}
            className={actionClass}
          >
            <Pencil className="size-4" />
          </button>
        ) : null}
        {mine ? (
          <button
            type="button"
            aria-label={armed ? "Click again to delete" : "Delete"}
            title={armed ? "Click again to delete" : "Delete"}
            onClick={() => {
              if (!armed) return setArmed(true);
              setArmed(false);
              remove.mutate({ id: message.id });
            }}
            className={cn(
              "rounded-control flex h-8 cursor-pointer items-center gap-1.5 px-2 transition-colors",
              armed
                ? "bg-danger text-canvas text-caption font-medium"
                : "text-fg-subtle hover:text-danger hover:bg-raised",
            )}
          >
            <Trash2 className="size-4" />
            {armed ? "Delete" : null}
          </button>
        ) : null}
      </div>
    </div>
  );
}
