import type { Message, OutMessage } from "~/features/chat/types";
import { expect, it } from "vitest";
import { listRows } from "~/features/messages/list-rows";

const message = (seq: number, authorId: string, createdAt: string) =>
  ({
    id: `m${seq}`,
    seq,
    authorId,
    createdAt,
    parentId: null,
    replyCount: 0,
    lastReplySeq: null,
    via: null,
    botName: null,
    botIconUrl: null,
  }) as Message;

it("runs from the newest up, with days, the new line and one block per author", () => {
  const rows = listRows({
    messages: [
      message(1, "jaan", "2026-12-20T09:00:00"),
      message(2, "jaan", "2026-12-21T09:00:00"),
      message(3, "jaan", "2026-12-21T09:02:00"),
      message(4, "jaan", "2026-12-21T09:03:00"),
    ],
    // m4 arrived over the live stream before its send got the answer.
    waiting: [{ id: "m4" }, { id: "out" }] as OutMessage[],
    opened: { readUpTo: 3, last: 4 },
    me: "mari",
    now: new Date("2026-12-21T12:00:00"),
  });
  expect(
    rows.map((row) =>
      row.kind === "message"
        ? `${row.key}${row.compact ? " compact" : ""}`
        : row.kind === "day"
          ? row.label
          : row.key,
    ),
  ).toEqual([
    "out",
    "m4",
    "new",
    "m3 compact",
    "m2",
    "Today",
    "m1",
    "Yesterday",
  ]);
});
