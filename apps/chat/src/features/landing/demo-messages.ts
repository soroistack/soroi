import type { MemberColorId } from "@soroi/suite/member-colors";
import type { Member } from "~/features/members/server/members";
import type { MessageView } from "~/features/messages/server/service";
import type { SessionData } from "~/features/session/functions";

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const person = (n: number, name: string, color: MemberColorId): Member => ({
  userId: uuid(n),
  name,
  email: `${name.split(" ")[0]!.toLowerCase()}@soroi.test`,
  role: "member",
  color,
});

export const you = person(1, "You", "indigo");
export const liis = person(2, "Liis Tamm", "amber");
export const jaan = person(3, "Jaan Tamm", "green");
export const mari = person(4, "Mari Tamm", "orange");
export const rasmus = person(5, "Rasmus Kask", "sky");
export const karin = person(6, "Karin Ots", "pink");
export const demoMembers = [jaan, karin, liis, mari, rasmus, you];

export const KITCHEN = uuid(11);
export const GENERAL = uuid(12);
export const ORDERS = uuid(13);
export const MARI_DIRECT = uuid(14);
const PAGE = uuid(15);

export const demoChannels = [
  { id: GENERAL, name: "general", topic: "Everyone who works here." },
  { id: KITCHEN, name: "kitchen", topic: "What we bake, and when." },
  { id: ORDERS, name: "orders", topic: "Straight from the web shop." },
];

// The demos show UTC, so the server and every visitor print the same hours.
export const demoSession: SessionData = {
  user: {
    id: you.userId,
    email: you.email,
    name: you.name,
    color: you.color ?? "indigo",
    pinnedApps: [],
  },
  workspace: null,
  role: "member",
  isAdmin: false,
  timeZone: "UTC",
  workspaces: [],
};

export const WEB_SHOP = "Web shop";
export const QUESTION = uuid(103);
export const SECTIONS = uuid(200);
export const sectionId = {
  replies: uuid(201),
  wait: uuid(202),
  tools: uuid(203),
  changes: uuid(204),
};
export const REPLIES = 5;

type Extra = Partial<
  Pick<MessageView, "parentId" | "reactions" | "replyCount" | "botName">
>;

export function newMessage(
  id: string,
  seq: number,
  channelId: string,
  authorId: string,
  createdAt: Date,
  body: string,
  extra: Extra = {},
): MessageView {
  return {
    id,
    seq,
    channelId,
    authorId,
    body,
    createdAt,
    parentId: null,
    editedAt: null,
    deleted: false,
    replyCount: 0,
    lastReplySeq: null,
    lastReplyAt: null,
    via: null,
    botName: null,
    botIconUrl: null,
    reactions: [],
    attachments: [],
    ...extra,
  };
}

/** One day in the chat of a café. It is always today, so the server builds it for every visit. */
export function demoMessages(now = new Date()) {
  const at = (time: string) => {
    const [hours, minutes] = time.split(":").map(Number);
    return new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate(),
        hours,
        minutes,
      ),
    );
  };
  const say = (
    n: number,
    channelId: string,
    author: { userId: string },
    time: string,
    body: string,
    extra?: Extra,
  ) => newMessage(uuid(n), n, channelId, author.userId, at(time), body, extra);
  const reply = (n: number, author: Member, time: string, body: string) =>
    say(n, KITCHEN, author, time, body, { parentId: QUESTION });
  const order = (n: number, time: string, body: string) =>
    say(n, ORDERS, { userId: uuid(16) }, time, body, { botName: WEB_SHOP });

  const messages = [
    say(98, GENERAL, karin, "08:02", "Morning! The heating man comes at 11."),
    say(99, GENERAL, liis, "08:05", "Let him in by the back door, please."),
    order(97, "08:15", "Order 1046: 2 rye loaves. Pick up tomorrow at 9:00"),
    say(100, ORDERS, karin, "08:20", "All of yesterday is packed."),
    say(
      101,
      KITCHEN,
      mari,
      "08:41",
      "The rye flour is here, three sacks. They are behind the door.",
    ),
    say(
      102,
      KITCHEN,
      jaan,
      "09:15",
      "The big oven is slow again. Give it ten more minutes.",
      { reactions: [{ emoji: "👍", userIds: [mari.userId, karin.userId] }] },
    ),
    say(
      103,
      KITCHEN,
      liis,
      "10:02",
      "Can we bake a kringel for 40 by Saturday at 10?",
      {
        reactions: [
          { emoji: "👀", userIds: [jaan.userId] },
          {
            emoji: "✅",
            userIds: [mari.userId, jaan.userId, rasmus.userId],
          },
        ],
      },
    ),
    reply(104, jaan, "10:05", "One that big does not fit in the oven."),
    reply(105, mari, "10:06", "Two for 20, then. I can start on Friday."),
    say(106, KITCHEN, mari, "10:07", "New cups are on the second shelf."),
    reply(
      107,
      liis,
      "10:08",
      `Good! It goes to Taebla. Could you drive, <@${rasmus.userId}>?`,
    ),
    reply(108, rasmus, "10:11", "Yes, I have the van from 8."),
    reply(109, liis, "10:12", "Then I tell them yes. Thank you!"),
    order(110, "10:40", "Order 1047: 12 cinnamon buns. Pick up today at 15:00"),
    say(111, GENERAL, jaan, "11:20", "He was here. The radiators are warm."),
    say(
      112,
      GENERAL,
      liis,
      "11:24",
      "Borscht for us at noon, it is on the stove.",
    ),
    say(
      113,
      MARI_DIRECT,
      mari,
      "11:31",
      "Could you take my Sunday shift? My godson has his birthday.",
    ),
    ...Object.values(sectionId).map((id, i) =>
      newMessage(id, 200 + i, PAGE, liis.userId, at("12:00"), "", {
        parentId: SECTIONS,
      }),
    ),
    newMessage(SECTIONS, 199, PAGE, liis.userId, at("12:00"), ""),
  ];
  return messages;
}

/** The thread of a message, with the counts the channel shows. */
export function threadOf(messages: MessageView[], rootId: string) {
  const replies = messages.filter((m) => m.parentId === rootId && !m.deleted);
  const last = replies.at(-1);
  const root = messages.find((m) => m.id === rootId)!;
  return {
    root: {
      ...root,
      replyCount: replies.length,
      lastReplySeq:
        replies.filter((m) => m.authorId !== you.userId).at(-1)?.seq ?? null,
      lastReplyAt: last?.createdAt ?? null,
    },
    replies,
  };
}
