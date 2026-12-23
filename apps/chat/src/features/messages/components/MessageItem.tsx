import type { MessageView } from "~/features/messages/server/service";
import { useState } from "react";
import { cn } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { MessageSquare, Pencil, SmilePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { CallCard } from "~/features/calls/components/CallCard";
import { shortStamp, timeLabel } from "~/features/clock/format";
import { EmojiPopover } from "~/features/emojis/components/EmojiPopover";
import { ReactionBar } from "~/features/emojis/components/ReactionBar";
import { useReaction } from "~/features/emojis/components/use-reaction";
import { AttachmentList } from "~/features/files/components/AttachmentList";
import { GifMessage } from "~/features/gifs/components/GifMessage";
import { gifOf } from "~/features/gifs/gif-message";
import { useMembers } from "~/features/members/components/use-members";
import { AuthorAvatar } from "~/features/messages/components/AuthorAvatar";
import { BotMark } from "~/features/messages/components/BotMark";
import { MessageBody } from "~/features/messages/components/MessageBody";
import { MessageEditor } from "~/features/messages/components/MessageEditor";
import { PENDING_SEQ } from "~/features/messages/messages-query";
import { useSpace } from "~/features/personal/components/space-context";
import { useRoomLink } from "~/features/personal/components/use-room-link";
import { useSpaceApi } from "~/features/personal/components/use-space-api";
import { useSession } from "~/features/session/components/use-session";

export function MessageItem({
  message,
  compact,
  newReplies = false,
  inThread = false,
}: {
  message: MessageView;
  compact: boolean;
  newReplies?: boolean;
  inThread?: boolean;
}) {
  const trpc = useSpaceApi();
  const roomLink = useRoomLink();
  const space = useSpace();
  const queryClient = useQueryClient();
  const session = useSession();
  const { nameOf } = useMembers();
  const [editing, setEditing] = useState(false);
  const [armed, setArmed] = useState(false);
  const react = useReaction(message);
  const pending = message.seq === PENDING_SEQ;
  const mine = message.authorId === session.user.id;
  const gif = gifOf(message.body);
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries(
        trpc.messages.list.infiniteQueryFilter({
          channelId: message.channelId,
        }),
      ),
      queryClient.invalidateQueries(trpc.messages.thread.pathFilter()),
    ]);
  const remove = useMutation(
    trpc.messages.delete.mutationOptions({
      onSuccess: refresh,
      onError: (error) => toast.error(error.message),
    }),
  );

  if (message.deleted)
    return (
      <div className="flex gap-3 px-4 py-1.5">
        <span className="size-8 shrink-0" />
        <div className="flex min-w-0 flex-col">
          <p className="text-fg-subtle text-sm">This message was deleted.</p>
          {!inThread ? (
            <ThreadLink message={message} isNew={newReplies} />
          ) : null}
        </div>
      </div>
    );

  const time = timeLabel(message.createdAt, session.timeZone);
  return (
    <div
      tabIndex={-1}
      className={cn(
        "group hover:bg-surface/60 focus-within:bg-surface/60 relative flex gap-3 px-4 transition-colors",
        compact ? "py-0.5" : "pt-2 pb-0.5",
        pending && "opacity-60",
      )}
    >
      {compact ? (
        <time
          dateTime={message.createdAt.toISOString()}
          className="text-fg-subtle text-2xs w-8 shrink-0 pt-1 text-right tabular-nums opacity-0 group-hover:opacity-100"
        >
          {time}
        </time>
      ) : (
        <AuthorAvatar message={message} />
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        {!compact ? (
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold">
              {message.botName ?? nameOf(message.authorId)}
            </span>
            {message.botName && !message.via ? <BotMark /> : null}
            <time
              dateTime={message.createdAt.toISOString()}
              title={shortStamp(message.createdAt, session.timeZone)}
              className="text-fg-subtle text-2xs tabular-nums"
            >
              {time}
            </time>
            {message.via ? (
              <span className="text-fg-subtle text-2xs">via {message.via}</span>
            ) : null}
          </div>
        ) : null}
        {editing ? (
          <MessageEditor message={message} onDone={() => setEditing(false)} />
        ) : (
          <>
            {message.call ? <CallCard call={message.call} /> : null}
            {gif ? (
              <GifMessage {...gif} />
            ) : message.body && !message.call ? (
              <MessageBody body={message.body} />
            ) : null}
            {message.editedAt ? (
              <span className="text-fg-subtle text-2xs">(edited)</span>
            ) : null}
            <AttachmentList files={message.attachments} />
            {!pending ? <ReactionBar message={message} /> : null}
          </>
        )}
        {!inThread ? <ThreadLink message={message} isNew={newReplies} /> : null}
      </div>
      {!pending && !editing ? (
        <div
          className="rounded-control bg-surface shadow-menu absolute -top-3 right-4 flex opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
          onMouseLeave={() => setArmed(false)}
        >
          <EmojiPopover
            label="Add reaction"
            onPick={(choice) => react(choice.emoji, true)}
            className="text-fg-subtle hover:text-fg hover:bg-raised rounded-control grid size-8 cursor-pointer place-items-center"
          >
            <SmilePlus className="size-4" />
          </EmojiPopover>
          {!inThread ? (
            <Link
              {...roomLink(message.channelId, message.id)}
              aria-label="Reply in thread"
              title="Reply in thread"
              className="text-fg-subtle hover:text-fg hover:bg-raised rounded-control grid size-8 place-items-center"
            >
              <MessageSquare className="size-4" />
            </Link>
          ) : null}
          {mine && !gif && !message.call ? (
            <button
              type="button"
              aria-label="Edit"
              title="Edit"
              onClick={() => setEditing(true)}
              className="text-fg-subtle hover:text-fg hover:bg-raised rounded-control grid size-8 cursor-pointer place-items-center"
            >
              <Pencil className="size-4" />
            </button>
          ) : null}
          {mine || (space === "workspace" && session.isAdmin) ? (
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
                "rounded-control flex h-8 cursor-pointer items-center gap-1.5 px-2",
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
      ) : null}
    </div>
  );
}

function ThreadLink({
  message,
  isNew,
}: {
  message: MessageView;
  isNew: boolean;
}) {
  const session = useSession();
  const roomLink = useRoomLink();
  if (!message.replyCount) return null;
  return (
    <Link
      {...roomLink(message.channelId, message.id)}
      className="text-caption rounded-control hover:bg-raised -ml-1.5 flex w-fit items-center gap-2 px-1.5 py-0.5"
    >
      <span className="text-accent font-semibold">
        {message.replyCount} {message.replyCount === 1 ? "reply" : "replies"}
      </span>
      {isNew ? <span className="text-fg font-medium">New</span> : null}
      {message.lastReplyAt ? (
        <span className="text-fg-subtle">
          Last {shortStamp(message.lastReplyAt, session.timeZone)}
        </span>
      ) : null}
    </Link>
  );
}
