import type { ChatState, Message, PullAnswer } from "~/features/chat/types";
import { describe, expect, it } from "vitest";
import {
  addPage,
  applyPull,
  mergeMessages,
  unreadOf,
  withReaction,
} from "~/features/chat/merge";

const message = (seq: number, change: Partial<Message> = {}): Message => ({
  id: `m${seq}`,
  seq,
  channelId: "c",
  parentId: null,
  authorId: "jaan",
  body: `text ${seq}`,
  createdAt: "2026-12-21T09:00:00.000Z",
  editedAt: null,
  replyCount: 0,
  lastReplySeq: null,
  lastReplyAt: null,
  via: null,
  botName: null,
  botIconUrl: null,
  reactions: [],
  deleted: false,
  attachments: [],
  notice: false,
  asOf: 1,
  ...change,
});

const state = (change: Partial<ChatState> = {}): ChatState => ({
  cursor: "1",
  channels: {},
  reads: { c: 0 },
  pendingReads: {},
  members: [],
  emojis: [],
  rooms: {},
  outbox: [],
  ...change,
});

const answer = (change: Partial<PullAnswer> = {}): PullAnswer => ({
  cursor: "2",
  full: false,
  channels: [],
  memberships: [{ channelId: "c", lastReadSeq: 0 }],
  messages: [],
  attachments: [],
  ...change,
});

const pulled = ({ seq, ...rest }: Message): PullAnswer["messages"][number] => ({
  ...rest,
  seq,
  deletedAt: null,
  noticeForYou: false,
});

describe("mergeMessages", () => {
  it("keeps the answer of the newest request and what sync said about the notice", () => {
    const old = [message(1, { body: "edited", asOf: 5, notice: true })];
    expect(mergeMessages(old, [message(1, { asOf: 3 })])[0]?.body).toBe(
      "edited",
    );
    const next = mergeMessages(old, [message(1, { body: "again", asOf: 6 })]);
    expect(next[0]).toMatchObject({ body: "again", notice: true });
  });
});

describe("applyPull", () => {
  it("adds new messages in order and keeps the loaded history", () => {
    const { next } = applyPull(
      state({ rooms: { c: { from: 0, messages: [message(2)] } } }),
      answer({ messages: [pulled(message(4)), pulled(message(3))] }),
      9,
    );
    expect(next.rooms?.c?.from).toBe(0);
    expect(next.rooms?.c?.messages.map((item) => item.seq)).toEqual([2, 3, 4]);
  });

  it("never moves a read line back that the server does not know yet", () => {
    const { next } = applyPull(
      state({ reads: { c: 7 }, pendingReads: { c: 7 } }),
      answer({ memberships: [{ channelId: "c", lastReadSeq: 3 }] }),
      9,
    );
    expect(next.reads).toEqual({ c: 7 });
  });

  it("drops a channel the person left, and has no history of a joined one", () => {
    const { next, touched } = applyPull(
      state({ rooms: { c: { from: 0, messages: [message(1)] } } }),
      answer({ memberships: [{ channelId: "d", lastReadSeq: 0 }] }),
      9,
    );
    expect(next.rooms).toEqual({ d: { from: null, messages: [] } });
    expect(touched.sort()).toEqual(["c", "d"]);
  });
});

describe("addPage", () => {
  it("puts an older page before the loaded messages", () => {
    const room = addPage(
      { from: 5, messages: [message(5)] },
      { messages: [message(3), message(4)], olderCursor: null },
      false,
    );
    expect(room.from).toBe(0);
    expect(room.messages.map((item) => item.seq)).toEqual([3, 4, 5]);
  });
});

describe("unreadOf", () => {
  it("counts new messages of others, and notices also in threads", () => {
    const room = {
      from: 0,
      messages: [
        message(1),
        message(2),
        message(3, { authorId: "mari" }),
        message(4, { parentId: "m1", notice: true }),
      ],
    };
    expect(unreadOf(room, 1, "mari")).toEqual({ count: 1, notices: 1 });
  });
});

describe("withReaction", () => {
  it("adds and takes back one person's emoji", () => {
    const one = message(1, { reactions: [{ emoji: "👍", userIds: ["jaan"] }] });
    const both = withReaction(one, "mari", "👍", true);
    expect(both).toEqual([{ emoji: "👍", userIds: ["jaan", "mari"] }]);
    expect(withReaction(one, "jaan", "👍", false)).toEqual([]);
  });
});
