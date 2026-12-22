// What the phone keeps of the server's answers: `sync.pull`, `messages.list` and `messages.thread`
// of `apps/chat`. Dates are ISO strings.

export type Channel = {
  id: string;
  kind: "channel" | "direct";
  name: string | null;
  topic: string;
  isDefault: boolean;
  createdAt: string;
  archivedAt: string | null;
  lastMessageAt: string | null;
  // Both people of a direct message, only you in a note to yourself. Empty for channels.
  people: string[];
};

export type Member = {
  userId: string;
  name: string;
  email: string;
  role: string;
  color: string | null;
};

export type Emoji = { id: string; name: string };

export type Attachment = {
  id: string;
  name: string;
  type: string;
  size: number;
  width: number | null;
  height: number | null;
};

export type Reaction = { emoji: string; userIds: string[] };

type MessageCore = {
  id: string;
  seq: number;
  channelId: string;
  parentId: string | null;
  authorId: string;
  body: string;
  createdAt: string;
  editedAt: string | null;
  replyCount: number;
  lastReplySeq: number | null;
  lastReplyAt: string | null;
  via: string | null;
  botName: string | null;
  botIconUrl: string | null;
  reactions: Reaction[];
};

export type Message = MessageCore & {
  deleted: boolean;
  attachments: Attachment[];
  // It mentions you, is a direct message to you or a reply in your thread.
  notice: boolean;
  // When the request that brought it started. An older answer never replaces a newer one.
  asOf: number;
};

/** A message as `messages.list`, `thread`, `send` and `edit` return it. */
export type MessageView = MessageCore & {
  deleted: boolean;
  attachments: Attachment[];
};

export type PullAnswer = {
  cursor: string;
  full: boolean;
  channels: Channel[];
  memberships: { channelId: string; lastReadSeq: number }[];
  messages: (MessageCore & {
    deletedAt: string | null;
    noticeForYou: boolean;
  })[];
  attachments: (Attachment & { messageId: string })[];
};

export type Room = {
  // The phone has every message from this seq on. 0 is the start of the channel, null means the
  // history was never loaded.
  from: number | null;
  // By seq, thread replies included.
  messages: Message[];
};

export type PickedFile = {
  uri: string;
  name: string;
  type: string;
  size: number;
  width: number | null;
  height: number | null;
};

export type OutFile = PickedFile & {
  // Set once the server has the file. It deletes files that no message uses after a day.
  uploaded: { id: string; at: number } | null;
};

/** A message on its way to the server. The id is final, so a resend is stored once. */
export type OutMessage = {
  id: string;
  channelId: string;
  parentId: string | null;
  body: string;
  createdAt: string;
  files: OutFile[];
  // The server refused it. It waits for the person to try again or delete it.
  error: string | null;
};

export type ChatState = {
  cursor: string | null;
  channels: Record<string, Channel>;
  // The channels the person is in, with their read line.
  reads: Record<string, number>;
  // Read lines the server does not know yet.
  pendingReads: Record<string, number>;
  members: Member[];
  emojis: Emoji[];
  rooms: Record<string, Room>;
  outbox: OutMessage[];
};
