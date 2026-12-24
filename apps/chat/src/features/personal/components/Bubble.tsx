import type { MessageView } from "~/features/messages/server/service";
import { useState } from "react";
import { cn, memberTint } from "@soroi/ui";
import { CallCard } from "~/features/calls/components/CallCard";
import { shortStamp, timeLabel } from "~/features/clock/format";
import { ReactionBar } from "~/features/emojis/components/ReactionBar";
import { AttachmentList } from "~/features/files/components/AttachmentList";
import { GifMessage } from "~/features/gifs/components/GifMessage";
import { gifOf } from "~/features/gifs/gif-message";
import { useMembers } from "~/features/members/components/use-members";
import { AuthorAvatar } from "~/features/messages/components/AuthorAvatar";
import { MessageBody } from "~/features/messages/components/MessageBody";
import { MessageEditor } from "~/features/messages/components/MessageEditor";
import { PENDING_SEQ } from "~/features/messages/messages-query";
import { BubbleActions } from "~/features/personal/components/BubbleActions";
import { ReplyQuote } from "~/features/personal/components/ReplyQuote";
import { useSession } from "~/features/session/components/use-session";

export function Bubble({
  message,
  inGroup,
  first,
  last,
  canWrite,
  onReply,
}: {
  message: MessageView;
  inGroup: boolean;
  /** The first and the last bubble of one person's messages in a row. */
  first: boolean;
  last: boolean;
  canWrite: boolean;
  onReply: () => void;
}) {
  const session = useSession();
  const { memberOf, nameOf } = useMembers();
  const [editing, setEditing] = useState(false);
  const mine = message.authorId === session.user.id;
  const pending = message.seq === PENDING_SEQ;
  const gif = gifOf(message.body);
  const color = memberOf(message.authorId)?.color;
  const { replyTo } = message;
  return (
    <div
      id={`m-${message.id}`}
      className={cn(
        "flex gap-2 px-4",
        first ? "pt-2.5" : "pt-1",
        mine && "justify-end",
        pending && "opacity-60",
      )}
    >
      {inGroup && !mine ? (
        <span className="flex w-8 shrink-0 items-end">
          {last ? <AuthorAvatar message={message} /> : null}
        </span>
      ) : null}
      <div
        tabIndex={-1}
        className={cn(
          "group rounded-panel relative flex max-w-4/5 min-w-0 flex-col px-3 py-1.5 outline-none sm:max-w-md lg:max-w-lg",
          mine ? "bg-accent/15" : "bg-surface",
          last && (mine ? "rounded-br-chip" : "rounded-bl-chip"),
          editing && "w-full",
        )}
      >
        {inGroup && !mine && first ? (
          <span
            className="text-caption font-semibold"
            style={color ? { color: memberTint(color).color } : undefined}
          >
            {nameOf(message.authorId)}
          </span>
        ) : null}
        {replyTo ? (
          <button
            type="button"
            aria-label="Show the answered message"
            onClick={() =>
              document
                .getElementById(`m-${replyTo.id}`)
                ?.scrollIntoView({ block: "center", behavior: "smooth" })
            }
            className="my-1 flex min-w-0 cursor-pointer"
          >
            <ReplyQuote reply={replyTo} className="flex-1" />
          </button>
        ) : null}
        {editing ? (
          <MessageEditor message={message} onDone={() => setEditing(false)} />
        ) : (
          <>
            {message.call ? <CallCard call={message.call} /> : null}
            <AttachmentList files={message.attachments} />
            <div className="flex flex-wrap items-end justify-end gap-x-3">
              {gif ? (
                <GifMessage {...gif} />
              ) : message.body && !message.call ? (
                <div className="mr-auto min-w-0">
                  <MessageBody body={message.body} />
                </div>
              ) : null}
              <time
                dateTime={message.createdAt.toISOString()}
                title={shortStamp(message.createdAt, session.timeZone)}
                className="text-fg-subtle text-2xs tabular-nums"
              >
                {message.editedAt ? "edited " : null}
                {timeLabel(message.createdAt, session.timeZone)}
              </time>
            </div>
            {!pending ? <ReactionBar message={message} /> : null}
          </>
        )}
        {canWrite && !pending && !editing ? (
          <BubbleActions
            message={message}
            mine={mine}
            onReply={onReply}
            onEdit={() => setEditing(true)}
          />
        ) : null}
      </div>
    </div>
  );
}
