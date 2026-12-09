import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

type LiveEvent = {
  kind: "message" | "conversation" | "inbox";
  number: number;
};

// Keeps open pages current: the server sends an event for every change in the workspace,
// also new questions from customers and answers sent by an agent over MCP.
// After a lost connection everything reloads once.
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
      if (event.kind === "inbox") {
        void queryClient.invalidateQueries(trpc.inbox.get.pathFilter());
        return;
      }
      void queryClient.invalidateQueries(trpc.conversations.list.pathFilter());
      void queryClient.invalidateQueries(
        trpc.conversations.counts.pathFilter(),
      );
      void queryClient.invalidateQueries(
        trpc.conversations.get.queryFilter({ number: event.number }),
      );
    };
    return () => source.close();
  }, [queryClient, trpc]);
}
