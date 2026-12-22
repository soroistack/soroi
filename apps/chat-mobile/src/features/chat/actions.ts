import type { Message, MessageView } from "~/features/chat/types";
import {
  addPage,
  fromView,
  mergeMessages,
  withReaction,
} from "~/features/chat/merge";
import {
  changeChat,
  changeRoom,
  chat,
  findMessage,
  putMessages,
} from "~/features/chat/store";
import { mutate, query } from "~/features/sync/api";
import { syncNow } from "~/features/sync/engine";

// What a person does in the app besides sending. These need a connection, except reading.

/** Moves the read line on. It works offline: the next sync sends it. */
export function markRead(channelId: string, seq: number) {
  const { reads, pendingReads } = chat();
  const line = reads[channelId];
  if (line === undefined || seq <= line) return;
  changeChat({
    reads: { ...reads, [channelId]: seq },
    pendingReads: { ...pendingReads, [channelId]: seq },
  });
  void syncNow();
}

type Page = { messages: MessageView[]; olderCursor: number | null };

async function loadPage(channelId: string, cursor?: number) {
  const asOf = Date.now();
  const page = await query<Page>("messages.list", { channelId, cursor });
  changeRoom(
    channelId,
    addPage(
      chat().rooms[channelId],
      {
        messages: page.messages.map((view) => fromView(view, asOf)),
        olderCursor: page.olderCursor,
      },
      cursor === undefined,
    ),
  );
}

/** The newest messages of a channel that sync does not bring: just joined, or only looked into. */
export function loadLatest(channelId: string) {
  return loadPage(channelId);
}

export async function loadOlder(channelId: string) {
  const from = chat().rooms[channelId]?.from;
  if (from) await loadPage(channelId, from);
}

/** All replies of a thread. The phone's own copy may lack old ones. */
export async function loadThread(rootId: string) {
  const asOf = Date.now();
  const { root, replies } = await query<{
    root: MessageView;
    replies: MessageView[];
  }>("messages.thread", { rootId });
  putMessages(
    root.channelId,
    [root, ...replies].map((view) => fromView(view, asOf)),
  );
}

function putReactions(message: Message, reactions: Message["reactions"]) {
  const room = chat().rooms[message.channelId];
  if (!room) return;
  changeRoom(message.channelId, {
    ...room,
    messages: mergeMessages(room.messages, [
      { ...message, reactions, asOf: Date.now() },
    ]),
  });
}

/** Shows the reaction at once and takes it back when the server refuses it. */
export async function react(
  messageId: string,
  userId: string,
  emoji: string,
  on: boolean,
) {
  const before = findMessage(messageId);
  if (!before) return;
  putReactions(before, withReaction(before, userId, emoji, on));
  try {
    const reactions = await mutate<Message["reactions"]>("emojis.react", {
      messageId,
      emoji,
      on,
    });
    putReactions(findMessage(messageId) ?? before, reactions);
  } catch (error) {
    putReactions(findMessage(messageId) ?? before, before.reactions);
    throw error;
  }
}

export async function editMessage(message: Message, body: string) {
  const asOf = Date.now();
  const view = await mutate<MessageView>("messages.edit", {
    id: message.id,
    body,
  });
  putMessages(message.channelId, [fromView(view, asOf)]);
}

export async function deleteMessage(message: Message) {
  await mutate("messages.delete", { id: message.id });
  await syncNow();
}

export async function joinChannel(channelId: string) {
  await mutate("channels.join", { channelId });
  await syncNow();
}

/** The direct message with a person, made on first use. */
export async function openDirect(userId: string) {
  const { id } = await mutate<{ id: string }>("channels.openDirect", {
    userId,
  });
  await syncNow();
  return id;
}
