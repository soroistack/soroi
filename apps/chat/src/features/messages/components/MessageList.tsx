import type { ReactNode } from "react";
import type { MessageView } from "~/features/messages/server/service";
import { Fragment } from "react";
import { dayKey, dayLabel } from "~/features/clock/format";
import { MessageItem } from "~/features/messages/components/MessageItem";
import { useSession } from "~/features/session/components/use-session";

// Messages of one author within five minutes show as one block.
const GROUP_MS = 5 * 60 * 1000;

function startsBlock(
  message: MessageView,
  previous: MessageView | undefined,
  timeZone: string,
) {
  if (!previous || previous.deleted || previous.replyCount > 0) return true;
  if (
    previous.authorId !== message.authorId ||
    previous.via !== message.via ||
    previous.botName !== message.botName ||
    previous.botIconUrl !== message.botIconUrl
  )
    return true;
  if (
    dayKey(previous.createdAt, timeZone) !== dayKey(message.createdAt, timeZone)
  )
    return true;
  return message.createdAt.getTime() - previous.createdAt.getTime() > GROUP_MS;
}

/**
 * A list of messages with day lines and a "New" line after the last one read.
 * The scroll box runs bottom-up (flex-col-reverse), so it opens at the newest message
 * on the server-rendered page, with no script and no jump.
 */
export function MessageList({
  messages,
  readUpTo,
  inThread = false,
  top,
  footer,
}: {
  messages: MessageView[];
  readUpTo: number | null;
  inThread?: boolean;
  top?: ReactNode;
  footer?: ReactNode;
}) {
  const session = useSession();
  const firstNew =
    readUpTo === null
      ? undefined
      : messages.find(
          (message) =>
            message.seq > readUpTo && message.authorId !== session.user.id,
        )?.id;
  return (
    <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain">
      <div className="flex flex-col pt-4 pb-3">
        {top}
        {messages.map((message, index) => {
          const previous = messages[index - 1];
          const newDay =
            !previous ||
            dayKey(previous.createdAt, session.timeZone) !==
              dayKey(message.createdAt, session.timeZone);
          return (
            <Fragment key={message.id}>
              {newDay ? (
                <DayLine
                  label={dayLabel(message.createdAt, session.timeZone)}
                />
              ) : null}
              {message.id === firstNew ? <NewLine /> : null}
              <MessageItem
                message={message}
                inThread={inThread}
                compact={
                  message.id !== firstNew &&
                  !newDay &&
                  !startsBlock(message, previous, session.timeZone)
                }
                newReplies={
                  readUpTo !== null && (message.lastReplySeq ?? 0) > readUpTo
                }
              />
            </Fragment>
          );
        })}
        {footer}
      </div>
    </div>
  );
}

function DayLine({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 px-4 pt-4 pb-1" role="separator">
      <span className="bg-line h-px flex-1" />
      <span className="text-fg-subtle text-2xs font-medium">{label}</span>
      <span className="bg-line h-px flex-1" />
    </div>
  );
}

function NewLine() {
  return (
    <div
      className="flex items-center gap-3 px-4 py-1"
      role="separator"
      aria-label="New messages"
    >
      <span className="bg-danger/50 h-px flex-1" />
      <span className="text-danger text-2xs font-semibold">New</span>
    </div>
  );
}
