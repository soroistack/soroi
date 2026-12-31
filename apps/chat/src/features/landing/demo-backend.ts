import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";
import type { DemoWorkspace } from "~/features/landing/demo-messages";
import type { MessageView } from "~/features/messages/server/service";
import type { IncomingPost } from "~/features/webhooks/slack-payload";
import type { AppRouter } from "~/platform/root-router";
import { QueryClient } from "@tanstack/react-query";
import { createTRPCClient } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { applyReaction } from "~/features/emojis/reaction-list";
import {
  newMessage,
  ORDERS,
  threadOf,
  WEB_SHOP,
  you,
} from "~/features/landing/demo-messages";
import { encodeMentions } from "~/features/messages/mentions";
import { messagesQuery } from "~/features/messages/messages-query";

type In = inferRouterInputs<AppRouter>;
type Out = inferRouterOutputs<AppRouter>;

const MINUTE = 60_000;

export type DemoBackend = ReturnType<typeof demoBackend>;

// Answers the app's own queries and changes in the browser, so the real chat works on the landing
// page without an account. Nothing leaves the tab.
export function demoBackend(workspace: DemoWorkspace) {
  let messages = workspace.messages();
  let seq = 1000;
  const read = new Map<string, number>();
  const readUpTo = (channelId: string) =>
    read.get(channelId) ?? workspace.readUpTo;

  const queryClient = new QueryClient({
    defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY } },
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

  function patch(id: string, change: (message: MessageView) => MessageView) {
    messages = messages.map((m) => (m.id === id ? change(m) : m));
  }

  function list(channelId: string): Out["messages"]["list"] {
    return {
      messages: messages
        .filter((m) => m.channelId === channelId && !m.parentId)
        .map((m) => threadOf(messages, m.id).root)
        .filter((m) => !m.deleted || m.replyCount > 0),
      olderCursor: null,
    };
  }

  function sidebar(): Out["channels"]["sidebar"] {
    const state = (channelId: string) => {
      const fresh = messages.filter(
        (m) =>
          m.channelId === channelId &&
          !m.parentId &&
          m.authorId !== you.userId &&
          m.seq > readUpTo(channelId),
      );
      return {
        id: channelId,
        isDefault: false,
        lastMessageAt: null,
        unread: fresh.length > 0,
        fresh: fresh.length,
      };
    };
    return {
      channels: workspace.channels.map(({ id, name }) => {
        const { fresh: _fresh, ...rest } = state(id);
        return { ...rest, notices: 0, kind: "channel", name, people: [] };
      }),
      directs: workspace.directs.map(({ id, person }) => {
        const { fresh, ...rest } = state(id);
        return {
          ...rest,
          notices: fresh,
          kind: "direct",
          name: null,
          people: [person.userId],
        };
      }),
    };
  }

  function channel(channelId: string): Out["channels"]["get"] {
    const found = workspace.channels.find((item) => item.id === channelId);
    const direct = workspace.directs.find((item) => item.id === channelId);
    return {
      id: channelId,
      kind: found ? "channel" : "direct",
      name: found?.name ?? null,
      topic: found?.topic ?? "",
      isDefault: false,
      archivedAt: null,
      createdBy: you.userId,
      joined: true,
      lastReadSeq: readUpTo(channelId),
      people: direct ? [direct.person.userId] : [],
      canManage: false,
    };
  }

  function add(
    channelId: string,
    authorId: string,
    body: string,
    extra: { id?: string; parentId?: string | null; botName?: string } = {},
  ) {
    const { id = crypto.randomUUID(), parentId = null, botName = null } = extra;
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
      { parentId, botName },
    );
    messages = [...messages, message];
    return message;
  }

  function send(input: In["messages"]["send"]) {
    const message = add(
      input.channelId,
      you.userId,
      encodeMentions(input.body.trim(), workspace.members),
      { id: input.id, parentId: input.parentId },
    );
    const reader = workspace.readers[input.channelId];
    if (reader)
      setTimeout(() => {
        patch(message.id, (m) => ({
          ...m,
          reactions: applyReaction(
            m.reactions,
            reader.person.userId,
            reader.emoji,
            true,
          ),
        }));
        void queryClient.invalidateQueries(trpc.messages.pathFilter());
      }, 1600);
    return message;
  }

  function answer(path: string, input: unknown): unknown {
    switch (path) {
      case "members.list":
        return workspace.members;
      case "emojis.list":
        return [];
      case "channels.sidebar":
        return sidebar();
      case "channels.get":
        return channel((input as In["channels"]["get"]).channelId);
      case "channels.markRead": {
        const { channelId, seq: upTo } = input as In["channels"]["markRead"];
        read.set(channelId, Math.max(readUpTo(channelId), upTo));
        return { ok: true };
      }
      case "messages.list":
        return list((input as In["messages"]["list"]).channelId);
      case "messages.thread":
        return threadOf(messages, (input as In["messages"]["thread"]).rootId);
      case "messages.send":
        return send(input as In["messages"]["send"]);
      case "messages.edit": {
        const { id, body } = input as In["messages"]["edit"];
        patch(id, (m) => ({
          ...m,
          body: encodeMentions(body.trim(), workspace.members),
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
          reactions: applyReaction(m.reactions, you.userId, emoji, on),
        }));
        return messages.find((m) => m.id === messageId)?.reactions;
      }
      default:
        return null;
    }
  }

  // The server renders the demos too, so what they show first is there without a request.
  queryClient.setQueryData(trpc.members.list.queryKey(), workspace.members);
  queryClient.setQueryData(trpc.emojis.list.queryKey(), []);
  queryClient.setQueryData(trpc.channels.sidebar.queryKey(), sidebar());
  for (const { id } of [...workspace.channels, ...workspace.directs]) {
    queryClient.setQueryData(
      trpc.channels.get.queryKey({ channelId: id }),
      channel(id),
    );
    queryClient.setQueryData(messagesQuery(trpc, id).queryKey, {
      pages: [list(id)],
      pageParams: [null],
    });
  }
  for (const rootId of workspace.threads)
    queryClient.setQueryData(
      trpc.messages.thread.queryKey({ rootId }),
      threadOf(messages, rootId),
    );

  /** A post to the secret address of #orders. */
  function receive(post: IncomingPost) {
    const text = encodeMentions(post.text, workspace.members);
    add(ORDERS, crypto.randomUUID(), text, {
      botName: post.username ?? WEB_SHOP,
    });
    void queryClient.invalidateQueries(trpc.messages.pathFilter());
    void queryClient.invalidateQueries(trpc.channels.sidebar.queryFilter());
  }

  return { queryClient, trpcClient, trpc, receive };
}
