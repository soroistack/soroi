import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";
import type { DemoChat } from "~/features/landing/demo-messages";
import type { MessageView } from "~/features/messages/server/service";
import type { IncomingPost } from "~/features/webhooks/slack-payload";
import type { AppRouter } from "~/platform/root-router";
import { QueryClient } from "@tanstack/react-query";
import { createTRPCClient, TRPCClientError } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { applyReaction } from "~/features/emojis/reaction-list";
import {
  CAFE,
  liis,
  newMessage,
  ORDERS,
  personalChats,
  personalMembers,
  personalMessages,
  QUESTION,
  SECTIONS,
  teamChats,
  teamMembers,
  teamMessages,
  threadOf,
  WEB_SHOP,
} from "~/features/landing/demo-messages";
import { encodeMentions } from "~/features/messages/mentions";
import { messagesQuery } from "~/features/messages/messages-query";

type In = inferRouterInputs<AppRouter>;
type Out = inferRouterOutputs<AppRouter>;

const MINUTE = 60_000;
const ANSWER_AFTER = 1600;
const allChats = [...teamChats, ...personalChats];

export function demoBackend() {
  let messages = [...teamMessages(), ...personalMessages()];
  let seq = 1000;
  const read = new Map(allChats.map((chat) => [chat.id, chat.readUpTo]));

  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY } },
  });
  const trpcClient = createTRPCClient<AppRouter>({
    links: [
      () =>
        ({ op }) =>
          observable((observer) => {
            if (op.path.endsWith("calls.start")) {
              observer.error(
                TRPCClientError.from(new Error("Sign in to start a call.")),
              );
              return;
            }
            observer.next({
              result: { type: "data", data: answer(op.path, op.input) },
            });
            observer.complete();
            if (op.type === "mutation") refresh();
          }),
    ],
  });
  const trpc = createTRPCOptionsProxy<AppRouter>({
    client: trpcClient,
    queryClient,
  });

  function refresh() {
    setTimeout(() => void queryClient.invalidateQueries());
  }

  function patch(id: string, change: (message: MessageView) => MessageView) {
    messages = messages.map((m) => (m.id === id ? change(m) : m));
  }

  function shown(channelId: string) {
    return messages
      .filter((m) => m.channelId === channelId && !m.parentId)
      .map((m) => threadOf(messages, m.id).root)
      .filter((m) => !m.deleted || m.replyCount > 0);
  }

  function list(channelId: string): Out["messages"]["list"] {
    return { messages: shown(channelId), olderCursor: null };
  }

  function summary(chat: DemoChat) {
    const all = shown(chat.id);
    const fresh = all.filter(
      (m) => m.authorId !== liis.userId && m.seq > read.get(chat.id)!,
    );
    const last = all.at(-1)!;
    return {
      id: chat.id,
      kind: chat.kind,
      name: chat.name,
      isDefault: false,
      createdAt: all[0]!.createdAt,
      lastMessageAt: last.createdAt,
      people: chat.people.map((person) => person.userId),
      unread: fresh.length > 0,
      notices: chat.kind === "channel" ? 0 : fresh.length,
      last: {
        authorId: last.authorId,
        body: last.body,
        createdAt: last.createdAt,
        fileName: null,
      },
    };
  }

  function teamSidebar(): Out["channels"]["sidebar"] {
    const chats = teamChats.map(summary);
    return {
      channels: chats.filter((chat) => chat.kind === "channel"),
      directs: chats.filter((chat) => chat.kind !== "channel"),
    };
  }

  function personalSidebar(): Out["personal"]["channels"]["sidebar"] {
    return {
      channels: [],
      directs: personalChats
        .map(summary)
        .sort((a, b) => b.lastMessageAt.getTime() - a.lastMessageAt.getTime()),
    };
  }

  function waiting(): Out["personal"]["waiting"] {
    const total = personalSidebar().directs.filter((c) => c.unread).length;
    return { asked: 0, total };
  }

  function unreadByWorkspace(): Out["channels"]["unreadByWorkspace"] {
    return {
      [CAFE.id]: teamChats.map(summary).filter((chat) => chat.unread).length,
    };
  }

  function channel(channelId: string): Out["channels"]["get"] {
    const chat = allChats.find((item) => item.id === channelId)!;
    return {
      id: channelId,
      kind: chat.kind,
      name: chat.name,
      topic: chat.topic,
      isDefault: false,
      archivedAt: null,
      createdBy: liis.userId,
      joined: true,
      lastReadSeq: read.get(channelId)!,
      people: chat.people.map((person) => person.userId),
      canManage: false,
      blocked: null,
    };
  }

  function add(
    channelId: string,
    authorId: string,
    body: string,
    extra: Parameters<typeof newMessage>[6] & { id?: string } = {},
  ) {
    const { id = crypto.randomUUID(), ...rest } = extra;
    const last = messages
      .filter((m) => m.channelId === channelId)
      .reduce((max, m) => Math.max(max, m.createdAt.getTime()), 0);
    const message = newMessage(
      id,
      ++seq,
      channelId,
      authorId,
      new Date(last + MINUTE),
      body,
      rest,
    );
    messages = [...messages, message];
    return message;
  }

  function send(input: In["messages"]["send"], replyToId?: string | null) {
    const quoted = messages.find((m) => m.id === replyToId);
    const message = add(
      input.channelId,
      liis.userId,
      encodeMentions(input.body.trim(), [...teamMembers, ...personalMembers]),
      {
        id: input.id,
        parentId: input.parentId ?? null,
        replyTo: quoted
          ? {
              id: quoted.id,
              authorId: quoted.authorId,
              body: quoted.body,
              fileName: null,
              deleted: false,
            }
          : null,
      },
    );
    const { person, emoji } = allChats.find(
      (chat) => chat.id === input.channelId,
    )!.answers;
    setTimeout(() => {
      patch(message.id, (m) => ({
        ...m,
        reactions: applyReaction(m.reactions, person.userId, emoji, true),
      }));
      refresh();
    }, ANSWER_AFTER);
    return message;
  }

  function answer(path: string, input: unknown): unknown {
    switch (path) {
      case "members.list":
        return teamMembers;
      case "personal.members.list":
        return personalMembers;
      case "channels.sidebar":
        return teamSidebar();
      case "personal.channels.sidebar":
        return personalSidebar();
      case "channels.unreadByWorkspace":
        return unreadByWorkspace();
      case "personal.waiting":
        return waiting();
    }
    switch (path.replace(/^personal\./, "")) {
      case "emojis.list":
      case "calls.open":
      case "bridges.places":
        return [];
      case "channels.get":
        return channel((input as In["channels"]["get"]).channelId);
      case "channels.markRead": {
        const { channelId, seq: upTo } = input as In["channels"]["markRead"];
        read.set(channelId, Math.max(read.get(channelId)!, upTo));
        return { ok: true };
      }
      case "messages.list":
        return list((input as In["messages"]["list"]).channelId);
      case "messages.thread":
        return threadOf(messages, (input as In["messages"]["thread"]).rootId);
      case "messages.send":
        return send(
          input as In["messages"]["send"],
          (input as In["personal"]["messages"]["send"]).replyToId,
        );
      case "messages.edit": {
        const { id, body } = input as In["messages"]["edit"];
        patch(id, (m) => ({
          ...m,
          body: encodeMentions(body.trim(), [
            ...teamMembers,
            ...personalMembers,
          ]),
          editedAt: m.createdAt,
        }));
        return messages.find((m) => m.id === id);
      }
      case "messages.delete":
        patch((input as In["messages"]["delete"]).id, (m) => ({
          ...m,
          body: "",
          deleted: true,
        }));
        return { ok: true };
      case "emojis.react": {
        const { messageId, emoji, on } = input as In["emojis"]["react"];
        patch(messageId, (m) => ({
          ...m,
          reactions: applyReaction(m.reactions, liis.userId, emoji, on),
        }));
        return messages.find((m) => m.id === messageId)?.reactions;
      }
      default:
        return null;
    }
  }

  queryClient.setQueryData(trpc.members.list.queryKey(), teamMembers);
  queryClient.setQueryData(
    trpc.personal.members.list.queryKey(),
    personalMembers,
  );
  queryClient.setQueryData(trpc.channels.sidebar.queryKey(), teamSidebar());
  queryClient.setQueryData(
    trpc.personal.channels.sidebar.queryKey(),
    personalSidebar(),
  );
  queryClient.setQueryData(
    trpc.channels.unreadByWorkspace.queryKey(),
    unreadByWorkspace(),
  );
  queryClient.setQueryData(trpc.personal.waiting.queryKey(), waiting());
  for (const [api, chats] of [
    [trpc, teamChats],
    [trpc.personal, personalChats],
  ] as const) {
    queryClient.setQueryData(api.emojis.list.queryKey(), []);
    queryClient.setQueryData(api.calls.open.queryKey(), []);
    for (const { id } of chats) {
      queryClient.setQueryData(
        api.channels.get.queryKey({ channelId: id }),
        channel(id),
      );
      queryClient.setQueryData(messagesQuery(api, id).queryKey, {
        pages: [list(id)],
        pageParams: [null],
      });
    }
  }
  for (const { id } of teamChats)
    queryClient.setQueryData(
      trpc.bridges.places.queryKey({ channelId: id }),
      [],
    );
  for (const rootId of [QUESTION, SECTIONS])
    queryClient.setQueryData(
      trpc.messages.thread.queryKey({ rootId }),
      threadOf(messages, rootId),
    );

  function receive(post: IncomingPost) {
    add(ORDERS, crypto.randomUUID(), encodeMentions(post.text, teamMembers), {
      botName: post.username ?? WEB_SHOP,
    });
    refresh();
  }

  return { queryClient, trpcClient, receive };
}
