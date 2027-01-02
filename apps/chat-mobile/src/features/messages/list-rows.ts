import type { Message, OutMessage } from "~/features/chat/types";
import { dayKey, dayLabel } from "~/features/clock/format";

// Messages of one author within five minutes show as one block, as on the web.
const GROUP_MS = 5 * 60 * 1000;

export type ListRow =
  | { kind: "day"; key: string; label: string }
  | { kind: "new"; key: string }
  | {
      kind: "message";
      key: string;
      message: Message;
      compact: boolean;
      newReplies: boolean;
    }
  | { kind: "waiting"; key: string; item: OutMessage };

function startsBlock(message: Message, previous: Message) {
  if (previous.deleted || previous.replyCount > 0) return true;
  if (
    previous.authorId !== message.authorId ||
    previous.via !== message.via ||
    previous.botName !== message.botName ||
    previous.botIconUrl !== message.botIconUrl
  )
    return true;
  return (
    Date.parse(message.createdAt) - Date.parse(previous.createdAt) > GROUP_MS
  );
}

/** The rows of a list, newest first: the list runs from the bottom up. */
export function listRows({
  messages,
  waiting,
  opened,
  me,
  now = new Date(),
}: {
  messages: Message[];
  waiting: OutMessage[];
  // The read line and the newest message when the screen opened. What comes later is no news: the
  // person sees it come. Null when nothing was new.
  opened: { readUpTo: number; last: number } | null;
  me: string;
  now?: Date;
}): ListRow[] {
  const rows: ListRow[] = [];
  let previous: Message | undefined;
  let newShown = false;
  for (const message of messages) {
    const day = dayKey(message.createdAt);
    const newDay = !previous || dayKey(previous.createdAt) !== day;
    if (newDay)
      rows.push({
        kind: "day",
        key: `day-${day}`,
        label: dayLabel(message.createdAt, now),
      });
    const firstNew =
      !newShown &&
      opened !== null &&
      message.seq > opened.readUpTo &&
      message.seq <= opened.last &&
      message.authorId !== me;
    if (firstNew) {
      newShown = true;
      rows.push({ kind: "new", key: "new" });
    }
    rows.push({
      kind: "message",
      key: message.id,
      message,
      compact:
        !firstNew && !newDay && !!previous && !startsBlock(message, previous),
      newReplies:
        opened !== null && (message.lastReplySeq ?? 0) > opened.readUpTo,
    });
    previous = message;
  }
  // The live stream may bring a message before its own send gets the answer.
  const sent = new Set(messages.map((message) => message.id));
  for (const item of waiting)
    if (!sent.has(item.id)) rows.push({ kind: "waiting", key: item.id, item });
  return rows.reverse();
}
