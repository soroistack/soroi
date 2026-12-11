import type { UnicodeEmoji } from "~/features/emojis/emoji-search";
import { queryOptions } from "@tanstack/react-query";

// The standard emojis load on first use, as their own chunk: about 45 KB gzipped.
export const unicodeEmojisQuery = queryOptions({
  queryKey: ["unicode-emojis"],
  queryFn: async (): Promise<UnicodeEmoji[]> => {
    const data = (await import("~/features/emojis/unicode-emojis.json"))
      .default as unknown as [string, string, string, string, number][];
    return data.map(([char, label, shortcodes, tags, group]) => ({
      char,
      label,
      shortcodes,
      tags,
      group,
    }));
  },
  staleTime: Number.POSITIVE_INFINITY,
  gcTime: Number.POSITIVE_INFINITY,
});
