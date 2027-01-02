import type {
  ChatState,
  Message,
  MessageView,
  PullAnswer,
  Room,
} from "~/features/chat/types";

// How server answers go into the phone's copy. Pure, so the rules are easy to test.

export function fromView(view: MessageView, asOf: number): Message {
  // These answers do not say who gets a notice. `mergeMessages` keeps what sync said.
  return { ...view, notice: false, asOf };
}

/** Puts messages into a list ordered by seq. The answer of the newest request wins. */
export function mergeMessages(old: Message[], incoming: Message[]): Message[] {
  if (!incoming.length) return old;
  const byId = new Map(old.map((message) => [message.id, message]));
  for (const message of incoming) {
    const known = byId.get(message.id);
    if (known && known.asOf > message.asOf) continue;
    byId.set(message.id, {
      ...message,
      notice: message.notice || (known?.notice ?? false),
    });
  }
  return [...byId.values()].sort((a, b) => a.seq - b.seq);
}

/** The state after a sync, and the rooms it changed. */
export function applyPull(
  state: ChatState,
  answer: PullAnswer,
  asOf: number,
): { next: Partial<ChatState>; touched: string[] } {
  const channels = answer.full ? {} : { ...state.channels };
  for (const channel of answer.channels) channels[channel.id] = channel;

  const reads: Record<string, number> = {};
  for (const { channelId, lastReadSeq } of answer.memberships)
    reads[channelId] = Math.max(
      lastReadSeq,
      state.pendingReads[channelId] ?? 0,
    );

  const files = new Map<string, Message["attachments"]>();
  for (const { messageId, ...file } of answer.attachments)
    files.set(messageId, [...(files.get(messageId) ?? []), file]);
  const incoming = new Map<string, Message[]>();
  for (const { deletedAt, noticeForYou, ...row } of answer.messages) {
    const deleted = deletedAt !== null;
    const message: Message = {
      ...row,
      deleted,
      reactions: deleted ? [] : row.reactions,
      attachments: files.get(row.id) ?? [],
      notice: noticeForYou,
      asOf,
    };
    incoming.set(row.channelId, [
      ...(incoming.get(row.channelId) ?? []),
      message,
    ]);
  }

  const rooms: Record<string, Room> = answer.full ? {} : { ...state.rooms };
  const touched = new Set<string>();
  for (const channelId of Object.keys(state.reads))
    if (!(channelId in reads)) {
      delete rooms[channelId];
      touched.add(channelId);
    }
  for (const channelId of Object.keys(reads)) {
    const messages = incoming.get(channelId) ?? [];
    if (answer.full) {
      // The first answer holds the newest messages of each channel, all of them in a short one.
      const sorted = mergeMessages([], messages);
      rooms[channelId] = { from: sorted[0]?.seq ?? 0, messages: sorted };
      touched.add(channelId);
      continue;
    }
    // A channel joined since the last sync: what came before is not here.
    const joined = !(channelId in state.reads);
    const room = rooms[channelId] ?? { from: null, messages: [] };
    if (!joined && !messages.length) continue;
    rooms[channelId] = {
      from: joined ? null : room.from,
      messages: mergeMessages(room.messages, messages),
    };
    touched.add(channelId);
  }
  return {
    next: { cursor: answer.cursor, channels, reads, rooms },
    touched: [...touched],
  };
}

/** Adds one page of `messages.list`. A page without a cursor before it starts the room anew. */
export function addPage(
  room: Room | undefined,
  page: { messages: Message[]; olderCursor: number | null },
  latest: boolean,
): Room {
  const from = page.olderCursor ?? 0;
  if (!latest)
    return {
      from,
      messages: mergeMessages(room?.messages ?? [], page.messages),
    };
  // Between an old copy and the newest page messages may be missing, so the old copy goes.
  const kept = room && room.from === null ? room.messages : [];
  return { from, messages: mergeMessages(kept, page.messages) };
}

/** The newest messages of a room, for the disk. */
export function trimRoom(room: Room, keep: number): Room {
  if (room.messages.length <= keep) return room;
  const messages = room.messages.slice(-keep);
  return {
    from: room.from === null ? null : Math.max(room.from, messages[0]!.seq),
    messages,
  };
}

/** Unread messages, and how many of them are for you: the same rules as the web's sidebar. */
export function unreadOf(
  room: Room | undefined,
  lastReadSeq: number | undefined,
  me: string,
) {
  let count = 0;
  let notices = 0;
  if (room && lastReadSeq !== undefined)
    for (const message of room.messages) {
      if (message.seq <= lastReadSeq || message.deleted) continue;
      if (message.notice) notices++;
      if (!message.parentId && message.authorId !== me) count++;
    }
  return { count, notices };
}

/** The list after a person adds (on) or takes back (off) one emoji, as the server does it. */
export function withReaction(
  message: Message,
  userId: string,
  emoji: string,
  on: boolean,
): Message["reactions"] {
  const list = message.reactions;
  const found = list.find((item) => item.emoji === emoji);
  const others = found?.userIds.filter((id) => id !== userId) ?? [];
  if (on && !found) return [...list, { emoji, userIds: [userId] }];
  return list
    .map((item) =>
      item === found
        ? { emoji, userIds: on ? [...others, userId] : others }
        : item,
    )
    .filter((item) => item.userIds.length > 0);
}
