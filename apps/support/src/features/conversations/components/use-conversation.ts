import { useSuspenseQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { useTRPC } from "~/platform/trpc-client";

export function useConversation() {
  const trpc = useTRPC();
  const { number } = useParams({ from: "/_app/inbox/$number" });
  const { data, dataUpdatedAt } = useSuspenseQuery(
    trpc.conversations.get.queryOptions({ number }),
  );
  return { ...data, loadedAt: dataUpdatedAt };
}
