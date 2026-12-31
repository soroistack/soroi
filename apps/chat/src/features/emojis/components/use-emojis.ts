import { useSuspenseQuery } from "@tanstack/react-query";
import { useSpaceApi } from "~/features/personal/components/use-space-api";

export function useEmojis() {
  const trpc = useSpaceApi();
  const { data } = useSuspenseQuery(trpc.emojis.list.queryOptions());
  const byName = new Map(data.map((item) => [item.name, item]));
  return {
    emojis: data,
    emojiOf: (name: string) => byName.get(name) ?? null,
  };
}
