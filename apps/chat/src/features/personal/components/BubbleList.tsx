import type { ReactNode } from "react";
import type { MessageView } from "~/features/messages/server/service";
import { Fragment } from "react";
import { dayKey, dayLabel } from "~/features/clock/format";
import { Bubble } from "~/features/personal/components/Bubble";
import { useSession } from "~/features/session/components/use-session";

// Messages of one person within five minutes stand close together.
const RUN_MS = 5 * 60 * 1000;

// Runs bottom-up (flex-col-reverse), so the server-rendered page opens at the newest message.
export function BubbleList({
  messages,
  readUpTo,
  inGroup,
  canWrite,
  onReply,
  top,
}: {
  messages: MessageView[];
  readUpTo: number;
  inGroup: boolean;
  canWrite: boolean;
  onReply: (message: MessageView) => void;
  top: ReactNode;
}) {
  const { timeZone, user } = useSession();
  const firstNew = messages.find(
    (message) => message.seq > readUpTo && message.authorId !== user.id,
  )?.id;
  // True when a line or another person stands between message `index - 1` and message `index`.
  function breaks(index: number) {
    const [before, after] = [messages[index - 1], messages[index]];
    return (
      !before ||
      !after ||
      after.id === firstNew ||
      before.authorId !== after.authorId ||
      dayKey(before.createdAt, timeZone) !==
        dayKey(after.createdAt, timeZone) ||
      after.createdAt.getTime() - before.createdAt.getTime() > RUN_MS
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain">
      <div className="mx-auto flex w-full max-w-3xl flex-col pt-6 pb-3">
        {top}
        {messages.map((message, index) => {
          const previous = messages[index - 1];
          const newDay =
            !previous ||
            dayKey(previous.createdAt, timeZone) !==
              dayKey(message.createdAt, timeZone);
          return (
            <Fragment key={message.id}>
              {newDay ? (
                <Line label={dayLabel(message.createdAt, timeZone)} />
              ) : null}
              {message.id === firstNew ? <Line label="New messages" /> : null}
              <Bubble
                message={message}
                inGroup={inGroup}
                first={breaks(index)}
                last={breaks(index + 1)}
                canWrite={canWrite}
                onReply={() => onReply(message)}
              />
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

function Line({ label }: { label: string }) {
  return (
    <div className="flex justify-center pt-4 pb-1" role="separator">
      <span className="bg-raised text-fg-muted text-2xs rounded-full px-3 py-0.5 font-medium">
        {label}
      </span>
    </div>
  );
}
