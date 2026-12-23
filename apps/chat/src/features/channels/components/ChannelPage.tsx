import type { ComposerHandle } from "~/features/messages/components/Composer";
import { useRef, useState } from "react";
import { Button } from "@soroi/ui";
import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { Hash, MessageCircle } from "lucide-react";
import { ChannelHeader } from "~/features/channels/components/ChannelHeader";
import { JoinBar } from "~/features/channels/components/JoinBar";
import { ThreadPanel } from "~/features/channels/components/ThreadPanel";
import { useChannel } from "~/features/channels/components/use-channel";
import { useMarkRead } from "~/features/channels/components/use-mark-read";
import { useMembers } from "~/features/members/components/use-members";
import { Composer } from "~/features/messages/components/Composer";
import { MessageList } from "~/features/messages/components/MessageList";
import { messagesQuery, PENDING_SEQ } from "~/features/messages/messages-query";
import { BlockedBar } from "~/features/personal/components/BlockedBar";
import { PersonalHeader } from "~/features/personal/components/PersonalHeader";
import { useSpace } from "~/features/personal/components/space-context";
import { useSpaceApi } from "~/features/personal/components/use-space-api";
import { useSession } from "~/features/session/components/use-session";

export function ChannelPage({
  channelId,
  threadId,
}: {
  channelId: string;
  threadId: string | null;
}) {
  const trpc = useSpaceApi();
  const space = useSpace();
  const session = useSession();
  const channel = useChannel(channelId);
  const { nameOf } = useMembers();
  const list = useSuspenseInfiniteQuery(messagesQuery(trpc, channelId));
  // The read line stays where it was when the channel opened.
  const [readUpTo] = useState(channel.joined ? channel.lastReadSeq : null);
  const composer = useRef<ComposerHandle>(null);
  const [dragging, setDragging] = useState(false);

  const messages = [...list.data.pages]
    .reverse()
    .flatMap((page) => page.messages);
  const newest = messages.reduce(
    (max, message) =>
      message.seq === PENDING_SEQ
        ? max
        : Math.max(max, message.seq, message.lastReplySeq ?? 0),
    0,
  );
  useMarkRead(channelId, newest, channel.joined);

  const canWrite =
    !channel.archivedAt &&
    !channel.blocked &&
    (channel.joined || channel.kind !== "channel");
  const title =
    channel.kind === "direct"
      ? channel.people[0] === session.user.id
        ? "your notes"
        : channel.people.map(nameOf).join(", ")
      : channel.kind === "group"
        ? channel.name!
        : `#${channel.name}`;

  return (
    <div className="flex min-h-0 flex-1">
      <section
        className="relative flex min-w-0 flex-1 flex-col"
        onDragOver={(event) => {
          if (!canWrite || !event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          if (event.currentTarget === event.target) setDragging(false);
        }}
        onDrop={(event) => {
          if (!canWrite) return;
          event.preventDefault();
          setDragging(false);
          composer.current?.addFiles([...event.dataTransfer.files]);
        }}
      >
        {space === "personal" ? (
          <PersonalHeader channel={channel} />
        ) : (
          <ChannelHeader channel={channel} />
        )}
        <MessageList
          messages={messages}
          readUpTo={readUpTo}
          top={
            list.hasNextPage ? (
              <div className="flex justify-center pb-2">
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={list.isFetchingNextPage}
                  onClick={() => void list.fetchNextPage()}
                >
                  Show older messages
                </Button>
              </div>
            ) : (
              <ChannelStart
                title={title}
                topic={channel.topic}
                direct={channel.kind === "direct"}
              />
            )
          }
        />
        {canWrite ? (
          <Composer
            ref={composer}
            channelId={channelId}
            placeholder={`Message ${title}`}
          />
        ) : channel.blocked ? (
          <BlockedBar channel={channel} />
        ) : (
          <JoinBar channel={channel} />
        )}
        {dragging ? (
          <div className="bg-accent/10 text-fg pointer-events-none absolute inset-2 grid place-items-center rounded-2xl text-sm font-medium">
            Drop files to add them to the message
          </div>
        ) : null}
      </section>
      {threadId ? (
        <ThreadPanel
          key={threadId}
          channelId={channelId}
          rootId={threadId}
          canWrite={canWrite}
          joined={channel.joined}
          readUpTo={readUpTo}
        />
      ) : null}
    </div>
  );
}

function ChannelStart({
  title,
  topic,
  direct,
}: {
  title: string;
  topic: string;
  direct: boolean;
}) {
  const space = useSpace();
  return (
    <div className="flex flex-col gap-1 px-4 pb-2">
      <span className="bg-raised text-fg-subtle grid size-10 place-items-center rounded-xl">
        {space === "personal" ? (
          <MessageCircle className="size-5" />
        ) : (
          <Hash className="size-5" />
        )}
      </span>
      <h2 className="font-display mt-2 text-lg font-medium tracking-tight">
        {direct
          ? `This is the start of your messages with ${title}.`
          : `This is the start of ${title}.`}
      </h2>
      {topic ? <p className="text-fg-muted text-sm">{topic}</p> : null}
    </div>
  );
}
