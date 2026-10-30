import type { QueryClient } from "@tanstack/react-query";
import type { useTRPC } from "~/platform/trpc-client";

// Starts loading what the assistant panel shows first. The button and ⌘J call it before
// they open the panel, so it usually opens filled.
export function prefetchAssistant(
  queryClient: QueryClient,
  trpc: ReturnType<typeof useTRPC>,
) {
  void queryClient.prefetchQuery(trpc.assistant.status.queryOptions());
  void queryClient.prefetchQuery(trpc.assistant.conversations.queryOptions());
}
