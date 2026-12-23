import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

type LiveEvent = {
  channelId: string;
  kind: "message" | "channel" | "read" | "emoji" | "call" | "elsewhere";
  messageId?: string;
  parentId?: string | null;
  // Set for personal chats: their queries are a branch of their own.
  personal?: true;
};

// Keeps open pages current: the server sends an event for every change in the workspace,
// also changes made by an agent over MCP, and for every change in the person's personal chats. After a lost connection everything reloads once.
export function useLiveUpdates() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  useEffect(() => {
    const source = new EventSource("/api/events");
    let connected = false;
    source.onopen = () => {
      if (connected) void queryClient.invalidateQueries();
      connected = true;
    };
    source.onmessage = (message: MessageEvent<string>) => {
      const event = JSON.parse(message.data) as LiveEvent;
      if (event.personal) {
        const { personal } = trpc;
        if (event.kind === "channel") {
          void queryClient.invalidateQueries(personal.pathFilter());
          return;
        }
        if (event.kind !== "read")
          void queryClient.invalidateQueries(personal.calls.open.pathFilter());
        if (event.kind !== "call") {
          void queryClient.invalidateQueries(
            personal.channels.sidebar.pathFilter(),
          );
          void queryClient.invalidateQueries(personal.waiting.pathFilter());
        }
        if (event.kind !== "read") {
          void queryClient.invalidateQueries(
            personal.messages.list.infiniteQueryFilter({
              channelId: event.channelId,
            }),
          );
          void queryClient.invalidateQueries(
            personal.messages.thread.pathFilter(),
          );
        }
        if (event.kind === "message")
          void queryClient.invalidateQueries(
            personal.messages.activity.pathFilter(),
          );
        return;
      }
      if (event.kind === "message" || event.kind === "call")
        void queryClient.invalidateQueries(trpc.calls.open.pathFilter());
      if (!["channel", "emoji", "call"].includes(event.kind))
        void queryClient.invalidateQueries(
          trpc.channels.unreadByWorkspace.pathFilter(),
        );
      if (event.kind === "elsewhere") return;
      if (event.kind === "emoji") {
        void queryClient.invalidateQueries(trpc.emojis.list.pathFilter());
        return;
      }
      if (event.kind !== "call")
        void queryClient.invalidateQueries(trpc.channels.sidebar.pathFilter());
      if (event.kind === "message" || event.kind === "call") {
        void queryClient.invalidateQueries(
          trpc.messages.list.infiniteQueryFilter({
            channelId: event.channelId,
          }),
        );
        void queryClient.invalidateQueries(trpc.messages.thread.pathFilter());
      }
      if (event.kind === "message") {
        void queryClient.invalidateQueries(trpc.messages.activity.pathFilter());
      }
      if (event.kind === "channel") {
        void queryClient.invalidateQueries(trpc.channels.browse.pathFilter());
        void queryClient.invalidateQueries(
          trpc.channels.get.queryFilter({ channelId: event.channelId }),
        );
        void queryClient.invalidateQueries(trpc.bridges.pathFilter());
      }
    };
    return () => source.close();
  }, [queryClient, trpc]);
}
