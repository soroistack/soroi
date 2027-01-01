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

export const liis = person(2, "Liis Tamm", "amber");
export const jaan = person(3, "Jaan Tamm", "green");
export const mari = person(4, "Mari Tamm", "orange");
export const rasmus = person(5, "Rasmus Kask", "sky");
export const karin = person(6, "Karin Ots", "pink");
export const oskar = person(7, "Oskar Tamm", "teal");
export const aino = person(8, "Aino Tamm", "violet");
export const piret = person(9, "Piret Lepik", "lime");

export const teamMembers = [jaan, karin, liis, mari, rasmus];
export const personalMembers = [aino, jaan, liis, mari, oskar, piret];

export const KITCHEN = uuid(11);
export const GENERAL = uuid(12);
export const ORDERS = uuid(13);
export const MARI_DIRECT = uuid(14);
const PAGE = uuid(15);
export const FAMILY = uuid(21);
export const OSKAR_CHAT = uuid(22);
export const AINO_CHAT = uuid(23);
export const PIRET_CHAT = uuid(24);

export type DemoChat = {
  id: string;
  kind: "channel" | "direct" | "group";
  name: string | null;
  topic: string;
  people: Member[];
  readUpTo: number;
  answers: { person: Member; emoji: string };
};

export const teamChats: DemoChat[] = [
  {
    id: GENERAL,
    kind: "channel",
    name: "general",
    topic: "Everyone who works here.",
    people: [],
    readUpTo: 109,
    answers: { person: jaan, emoji: "👍" },
  },
  {
    id: KITCHEN,
    kind: "channel",
    name: "kitchen",
    topic: "What we bake, and when.",
    people: [],
    readUpTo: 109,
    answers: { person: jaan, emoji: "👍" },
  },
  {
    id: ORDERS,
    kind: "channel",
    name: "orders",
    topic: "Straight from the web shop.",
    people: [],
    readUpTo: 109,
    answers: { person: karin, emoji: "👍" },
  },
  {
    id: MARI_DIRECT,
    kind: "direct",
    name: null,
    topic: "",
    people: [mari],
    readUpTo: 109,
    answers: { person: mari, emoji: "👍" },
  },
];

export const personalChats: DemoChat[] = [
  {
    id: OSKAR_CHAT,
    kind: "direct",
    name: null,
    topic: "",
    people: [oskar],
    readUpTo: 302,
    answers: { person: oskar, emoji: "❤️" },
  },
  {
    id: AINO_CHAT,
    kind: "direct",
    name: null,
    topic: "",
    people: [aino],
    readUpTo: 321,
    answers: { person: aino, emoji: "❤️" },
  },
  {
    id: FAMILY,
    kind: "group",
    name: "Tamm family",
    topic: "",
    people: [aino, jaan, mari, oskar],
    readUpTo: 339,
    answers: { person: aino, emoji: "🧇" },
  },
  {
    id: PIRET_CHAT,
    kind: "direct",
    name: null,
    topic: "",
    people: [piret],
    readUpTo: 349,
    answers: { person: piret, emoji: "🎶" },
  },
];

export const CAFE = {
  id: uuid(31),
  name: "Tamme kohvik",
  createdAt: new Date("2026-03-02T08:00:00Z"),
};
const cafeRole = { ...CAFE, role: "owner" as const };

export const demoSession: SessionData = {
  user: {
    id: liis.userId,
    email: liis.email,
    name: liis.name,
    color: "amber",
    pinnedApps: [],
    firstOpen: false,
  },
  workspace: CAFE,
  role: "owner",
  isAdmin: false,
  hasGifs: false,
  timeZone: "UTC",
  lastSpace: "workspace",
  workspaces: [cafeRole],
};

export const WEB_SHOP = "Web shop";
export const QUESTION = uuid(103);
export const SECTIONS = uuid(200);
export const sectionId = {
  sides: uuid(201),
  replies: uuid(202),
  tools: uuid(203),
  family: uuid(204),
  changes: uuid(205),
};
export const REPLIES = 5;
export const LIIS_ANSWERS = "At seven, with buns!";

type Extra = Partial<
  Pick<MessageView, "parentId" | "reactions" | "botName" | "replyTo">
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
    call: null,
    replyTo: null,
    ...extra,
  };
}

function todayAt(time: string) {
  const now = new Date();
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
}

function say(
  n: number,
  channelId: string,
  author: { userId: string },
  time: string,
  body: string,
  extra?: Extra,
) {
  return newMessage(
    uuid(n),
    n,
    channelId,
    author.userId,
    todayAt(time),
    body,
    extra,
  );
}

export function teamMessages() {
  const reply = (n: number, author: Member, time: string, body: string) =>
    say(n, KITCHEN, author, time, body, { parentId: QUESTION });
  const order = (n: number, time: string, body: string) =>
    say(n, ORDERS, { userId: uuid(16) }, time, body, { botName: WEB_SHOP });

  return [
    order(97, "08:15", "Order 1046: 2 rye loaves. Pick up tomorrow at 9:00"),
    say(98, GENERAL, karin, "08:02", "Morning! The heating man comes at 11."),
    say(99, GENERAL, liis, "08:05", "Let him in by the back door, please."),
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
          { emoji: "✅", userIds: [mari.userId, jaan.userId, rasmus.userId] },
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
      mari,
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
    say(199, PAGE, liis, "12:00", ""),
    say(200, PAGE, liis, "12:00", ""),
    ...Object.values(sectionId).map((id, i) =>
      newMessage(id, 201 + i, PAGE, liis.userId, todayAt("12:00"), "", {
        parentId: SECTIONS,
      }),
    ),
  ];
}

function oskarMessages(from: number) {
  return [
    say(
      from,
      OSKAR_CHAT,
      oskar,
      "15:44",
      "I found my skates. They are too small.",
    ),
    say(
      from + 1,
      OSKAR_CHAT,
      liis,
      "15:58",
      "Then we look for new ones on Saturday.",
    ),
    say(
      from + 2,
      OSKAR_CHAT,
      oskar,
      "17:41",
      "When are you home? I ate all the soup.",
    ),
  ];
}

export function personalMessages() {
  const waffles = say(
    334,
    FAMILY,
    aino,
    "16:32",
    "I found the old waffle iron in the cellar!",
    {
      reactions: [{ emoji: "🧇", userIds: [oskar.userId, jaan.userId] }],
    },
  );
  return [
    ...oskarMessages(301),
    say(320, AINO_CHAT, liis, "12:10", "Did the doctor call you back?"),
    say(
      321,
      AINO_CHAT,
      aino,
      "16:40",
      "Yes, all is well. Could you bring me two eggs?",
    ),
    say(331, FAMILY, liis, "16:05", "Who is home for dinner?"),
    say(332, FAMILY, oskar, "16:06", "Me. I am always home for dinner."),
    say(333, FAMILY, jaan, "16:20", "At seven. I will take the bread."),
    waffles,
    say(335, FAMILY, mari, "16:34", "Does it still work?", {
      replyTo: {
        id: waffles.id,
        authorId: waffles.authorId,
        body: waffles.body,
        fileName: null,
        deleted: false,
      },
    }),
    say(336, FAMILY, aino, "16:35", "It makes smoke and waffles."),
    say(
      341,
      PIRET_CHAT,
      piret,
      "09:30",
      "Choir is at six tomorrow, not seven.",
    ),
    say(342, PIRET_CHAT, liis, "09:41", "Good that you told me!"),
  ];
}

export function heroPersonalMessages() {
  return [
    ...oskarMessages(401),
    say(404, OSKAR_CHAT, liis, "17:43", LIIS_ANSWERS, {
      reactions: [{ emoji: "❤️", userIds: [oskar.userId] }],
    }),
  ];
}

export function threadOf(messages: MessageView[], rootId: string) {
  const replies = messages.filter((m) => m.parentId === rootId && !m.deleted);
  const last = replies.at(-1);
  const root = messages.find((m) => m.id === rootId)!;
  return {
    root: {
      ...root,
      replyCount: replies.length,
      lastReplySeq:
        replies.filter((m) => m.authorId !== liis.userId).at(-1)?.seq ?? null,
      lastReplyAt: last?.createdAt ?? null,
    },
    replies,
  };
}
