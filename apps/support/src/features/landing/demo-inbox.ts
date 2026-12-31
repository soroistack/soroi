import type {
  ConversationView,
  MessageView,
} from "~/features/conversations/server/service";
import type { Member } from "~/features/members/server/members";
import type { AppRouter } from "~/platform/root-router";
import { QueryClient } from "@tanstack/react-query";
import { createTRPCClient } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { shortStamp } from "~/features/clock/format";
import { previewOf, subjectFrom } from "~/features/email/email-text";

export interface Thread {
  conversation: ConversationView;
  messages: MessageView[];
}

export const SITE = "vosusaunad.ee";
export const INBOX_NAME = "Võsu saunad";
export const GREETING = "Hi! Ask us anything about the saunas.";

// The clock of the demos: a Friday morning in Võsu.
const MORNING = new Date("2026-12-18T08:12:00+02:00");
export const demoTime = (date: Date, now = MORNING) =>
  shortStamp(date, "Europe/Tallinn", now);
export const EVENING = new Date("2026-12-17T21:48:00+02:00");

const member = (
  userId: string,
  name: string,
  color: Member["color"],
): Member => ({
  userId,
  name,
  color,
  email: `${userId}@vosusaunad.ee`,
  role: "member",
});

export const liis = member("liis", "Liis Tamm", "amber");
const members = [
  member("jaan", "Jaan Tamm", "green"),
  liis,
  member("mari", "Mari Tamm", "orange"),
];

type Line = [
  author: "customer" | "jaan" | "liis" | "mari",
  at: Date,
  body: string,
];

function thread(
  number: number,
  customer: Pick<
    ConversationView,
    "customerName" | "customerEmail" | "channel"
  >,
  lines: Line[],
  subject = subjectFrom(lines[0]![2]),
): Thread {
  const messages = lines.map(
    ([author, createdAt, body], index): MessageView => {
      const team = author !== "customer";
      return {
        id: `${number}-${index}`,
        author: team ? "team" : "customer",
        authorId: team ? author : null,
        via: null,
        source: team ? "app" : customer.channel,
        body,
        emailedAt: team && customer.customerEmail ? createdAt : null,
        createdAt,
      };
    },
  );
  const last = messages.at(-1)!;
  return {
    conversation: {
      id: String(number),
      number,
      subject,
      status: "open",
      assigneeId: messages.find((m) => m.author === "team")?.authorId ?? null,
      pageUrl: customer.channel === "chat" ? `https://${SITE}/` : null,
      waiting: last.author === "customer",
      preview: previewOf(last.body),
      lastMessageAt: last.createdAt,
      createdAt: messages[0]!.createdAt,
      closedAt: null,
      ...customer,
    },
    messages,
  };
}

export const grete = thread(
  58,
  { customerName: null, customerEmail: "grete@gretesaar.ee", channel: "chat" },
  [
    [
      "customer",
      EVENING,
      "Hi! We have the big sauna on Saturday. Can our dog come along?",
    ],
    [
      "liis",
      MORNING,
      "Hi! Gladly, just not in the steam room. I will leave a water bowl by the door.",
    ],
  ],
);

export const others = [
  thread(
    57,
    {
      customerName: "Peeter Mägi",
      customerEmail: "peeter@magipuit.ee",
      channel: "email",
    },
    [
      [
        "customer",
        new Date("2026-12-17T19:06:00+02:00"),
        "Hello,\n\nwe were there with the whole workshop on 12 December. Could the invoice go to our company, Mägi Puit OÜ?",
      ],
    ],
    "Invoice for 12 December",
  ),
  thread(
    55,
    { customerName: null, customerEmail: "kati@katikask.ee", channel: "chat" },
    [
      [
        "customer",
        new Date("2026-12-17T15:20:00+02:00"),
        "Do you have towels, or do we bring our own?",
      ],
      [
        "jaan",
        new Date("2026-12-17T15:41:00+02:00"),
        "We have them, 3 euros each. Bring your own if you like, there is a warm rail to dry them on.",
      ],
    ],
  ),
];

const NOBODY = "The visitor has no conversation yet.";

// The inbox of the demos. It answers the app's own queries and changes in the browser, with the
// rules of conversations/server/service.ts. Nothing is sent anywhere.
export function demoBackend(onEmailed: (number: number) => void) {
  let threads = [grete, ...others];
  // Demo time goes on by a minute with every message.
  let minutes = 0;

  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  const trpcClient = createTRPCClient<AppRouter>({
    links: [
      () =>
        ({ op }) =>
          observable((observer) => {
            observer.next({
              result: { type: "data", data: answer(op.path, op.input) },
            });
            observer.complete();
          }),
    ],
  });
  const trpc = createTRPCOptionsProxy<AppRouter>({
    client: trpcClient,
    queryClient,
  });
  queryClient.setQueryData(trpc.members.list.queryKey(), members);
  queryClient.setQueryData(trpc.conversations.list.queryKey({}), openThreads());
  for (const item of threads)
    queryClient.setQueryData(
      trpc.conversations.get.queryKey({ number: item.conversation.number }),
      item,
    );

  function openThreads() {
    return threads
      .map((item) => item.conversation)
      .filter((item) => item.status === "open")
      .sort((a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime());
  }

  const find = (number: number) => {
    const found = threads.find((item) => item.conversation.number === number);
    if (!found) throw new Error(NOBODY);
    return found;
  };

  function change(
    number: number,
    conversation: Partial<ConversationView>,
    message?: Pick<
      MessageView,
      "author" | "authorId" | "source" | "body" | "emailedAt"
    >,
  ) {
    const old = find(number);
    const now = new Date(MORNING.getTime() + (minutes + 1) * 60_000);
    if (message) minutes += 1;
    const next: Thread = {
      conversation: {
        ...old.conversation,
        ...(message && {
          status: "open",
          closedAt: null,
          waiting: message.author === "customer",
          preview: previewOf(message.body),
          lastMessageAt: now,
        }),
        ...conversation,
      },
      messages: message
        ? [
            ...old.messages,
            {
              id: `${number}-${old.messages.length}`,
              via: null,
              createdAt: now,
              ...message,
            },
          ]
        : old.messages,
    };
    threads = threads.map((item) => (item === old ? next : item));
    return next;
  }

  function answer(path: string, input: unknown) {
    if (path === "conversations.list") return openThreads();
    if (path === "members.list") return members;
    const { number, body, close, ...changes } = input as {
      number: number;
      body: string;
      close?: boolean;
    } & Partial<ConversationView>;
    if (path === "conversations.get") return find(number);
    if (path === "conversations.update")
      return change(number, changes).conversation;
    const { assigneeId, customerEmail } = find(number).conversation;
    const next = change(
      number,
      {
        status: close ? "closed" : "open",
        assigneeId: assigneeId ?? liis.userId,
      },
      {
        author: "team",
        authorId: liis.userId,
        source: "app",
        body: body.trim(),
        emailedAt: customerEmail ? MORNING : null,
      },
    );
    if (customerEmail) onEmailed(number);
    // "emailed" stays false: the app would say that it sent an e-mail, and here it did not.
    return {
      conversation: next.conversation,
      message: next.messages.at(-1),
      emailed: false,
    };
  }

  const refresh = () =>
    queryClient.invalidateQueries(trpc.conversations.pathFilter());

  // A closed conversation stays closed: the next chat message starts a new one.
  function writeInChat(current: number | null, body: string) {
    const text = body.trim();
    const message = {
      author: "customer",
      authorId: null,
      source: "chat",
      body: text,
      emailedAt: null,
    } as const;
    if (current && find(current).conversation.status === "open") {
      change(current, {}, message);
      void refresh();
      return current;
    }
    const number = Math.max(...threads.map((t) => t.conversation.number)) + 1;
    const at = new Date(MORNING.getTime() + ++minutes * 60_000);
    const made = thread(
      number,
      { customerName: null, customerEmail: null, channel: "chat" },
      [["customer", at, text]],
    );
    threads = [made, ...threads];
    queryClient.setQueryData(trpc.conversations.get.queryKey({ number }), made);
    void refresh();
    return number;
  }

  function leaveEmail(number: number, email: string) {
    change(number, { customerEmail: email.trim().toLowerCase() });
    void refresh();
  }

  // An e-mail also brings the name of its sender.
  function replyByEmail(number: number, body: string) {
    change(
      number,
      number === grete.conversation.number
        ? { customerName: "Grete Saar" }
        : {},
      {
        author: "customer",
        authorId: null,
        source: "email",
        body: body.trim(),
        emailedAt: null,
      },
    );
    void refresh();
  }

  return { queryClient, trpcClient, writeInChat, leaveEmail, replyByEmail };
}
