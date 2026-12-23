import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useMarkRead } from "~/features/channels/components/use-mark-read";
import { Composer } from "~/features/messages/components/Composer";
import { MessageItem } from "~/features/messages/components/MessageItem";
import { MessageList } from "~/features/messages/components/MessageList";
import { PENDING_SEQ } from "~/features/messages/messages-query";
import { useRoomLink } from "~/features/personal/components/use-room-link";
import { useSpaceApi } from "~/features/personal/components/use-space-api";

export function ThreadPanel({
  channelId,
  rootId,
  canWrite,
  joined,
  readUpTo,
}: {
  channelId: string;
  rootId: string;
  canWrite: boolean;
  joined: boolean;
  readUpTo: number | null;
}) {
  const trpc = useSpaceApi();
  const roomLink = useRoomLink();
  const { data } = useSuspenseQuery(
    trpc.messages.thread.queryOptions({ rootId }),
  );
  const newest = data.replies.reduce(
    (max, reply) =>
      reply.seq === PENDING_SEQ ? max : Math.max(max, reply.seq),
    data.root.seq,
  );
  useMarkRead(channelId, newest, joined);
  return (
    <aside className="bg-surface absolute inset-0 z-10 flex min-w-0 flex-col lg:static lg:w-96 lg:shrink-0 xl:w-md">
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-4">
        <h2 className="font-display text-base font-medium tracking-tight">
          Thread
        </h2>
        <Link
          {...roomLink(channelId)}
          aria-label="Close thread"
          className="rounded-control text-fg-subtle hover:bg-raised hover:text-fg grid size-9 place-items-center"
        >
          <X className="size-4" />
        </Link>
      </div>
      <MessageList
        messages={data.replies}
        readUpTo={readUpTo}
        inThread
        top={
          <div className="flex flex-col gap-2 pb-2">
            <MessageItem message={data.root} compact={false} inThread />
            <p className="text-fg-subtle text-2xs px-4">
              {data.replies.length === 0
                ? "No replies yet."
                : `${data.replies.length} ${data.replies.length === 1 ? "reply" : "replies"}`}
            </p>
          </div>
        }
      />
      {canWrite && !data.root.deleted ? (
        <Composer
          channelId={channelId}
          parentId={rootId}
          placeholder="Reply in thread"
        />
      ) : null}
    </aside>
  );
}
