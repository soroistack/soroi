import { useSuspenseQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

export function useEmojis() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.emojis.list.queryOptions());
  const byName = new Map(data.map((item) => [item.name, item]));
  return {
    emojis: data,
    emojiOf: (name: string) => byName.get(name) ?? null,
  };
}
