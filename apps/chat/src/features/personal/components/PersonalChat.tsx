import type { ComposerHandle } from "~/features/messages/components/Composer";
import type {
  MessageView,
  ReplyView,
} from "~/features/messages/server/service";
import { useRef, useState } from "react";
import { Button } from "@soroi/ui";
import { useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { useChannel } from "~/features/channels/components/use-channel";
import { useMarkRead } from "~/features/channels/components/use-mark-read";
import { useMembers } from "~/features/members/components/use-members";
import { Composer } from "~/features/messages/components/Composer";
import { messagesQuery, PENDING_SEQ } from "~/features/messages/messages-query";
import { BlockedBar } from "~/features/personal/components/BlockedBar";
import { BubbleList } from "~/features/personal/components/BubbleList";
import { ChatHeader } from "~/features/personal/components/ChatHeader";
import { useTRPC } from "~/platform/trpc-client";

export function PersonalChat({
  channelId,
  autoFocus = true,
}: {
  channelId: string;
  autoFocus?: boolean;
}) {
  const trpc = useTRPC();
  const chat = useChannel(channelId);
  const { nameOf } = useMembers();
  const list = useSuspenseInfiniteQuery(
    messagesQuery(trpc.personal, channelId),
  );
  // The "New messages" line stays where it was when the chat opened.
  const [readUpTo] = useState(chat.lastReadSeq);
  const [replyTo, setReplyTo] = useState<ReplyView | null>(null);
  const [dragging, setDragging] = useState(false);
  const composer = useRef<ComposerHandle>(null);

  const messages = [...list.data.pages]
    .reverse()
    .flatMap((page) => page.messages);
  const newest = messages.reduce(
    (max, message) =>
      message.seq === PENDING_SEQ ? max : Math.max(max, message.seq),
    0,
  );
  useMarkRead(channelId, newest, true);

  const group = chat.kind === "group";
  const title = group ? chat.name! : nameOf(chat.people[0]);
  const canWrite = !chat.blocked;

  function reply(message: MessageView) {
    setReplyTo({
      id: message.id,
      authorId: message.authorId,
      body: message.body,
      fileName: message.attachments[0]?.name ?? null,
      deleted: false,
    });
    composer.current?.focus();
  }

  return (
    <section
      className="bg-canvas relative flex min-h-0 min-w-0 flex-1 flex-col"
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
      <ChatHeader chat={chat} />
      <BubbleList
        messages={messages}
        readUpTo={readUpTo}
        inGroup={group}
        canWrite={canWrite}
        onReply={reply}
        top={
          list.hasNextPage ? (
            <Button
              size="sm"
              variant="ghost"
              className="self-center"
              disabled={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
            >
              Show older messages
            </Button>
          ) : messages.length ? null : (
            <p className="text-fg-subtle pb-6 text-center text-sm">
              No messages yet. Say hello.
            </p>
          )
        }
      />
      <div className="mx-auto w-full max-w-3xl">
        {canWrite ? (
          <Composer
            ref={composer}
            channelId={channelId}
            placeholder={`Message ${title}`}
            autoFocus={autoFocus}
            replyTo={replyTo}
            onReplyChange={setReplyTo}
          />
        ) : (
          <BlockedBar channel={chat} />
        )}
      </div>
      {dragging ? (
        <div className="bg-accent/10 text-fg rounded-panel pointer-events-none absolute inset-2 grid place-items-center text-sm font-medium">
          Drop files to add them to the message
        </div>
      ) : null}
    </section>
  );
}
