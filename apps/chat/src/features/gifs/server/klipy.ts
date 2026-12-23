import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { isKlipyMedia } from "~/features/gifs/gif-message";
import { env } from "~/platform/env";

const image = z.object({
  url: z.string().refine(isKlipyMedia),
  width: z.number(),
  height: z.number(),
});
const item = z.object({
  slug: z.string(),
  title: z.string(),
  file: z.object({
    md: z.object({ webp: image }),
    sm: z.object({ webp: image, jpg: image }),
  }),
});
const answer = z.object({ data: z.object({ data: z.array(z.unknown()) }) });

/** Searches KLIPY, most popular first. KLIPY gets the search text and this server's address, nothing about the person. */
export async function searchGifs(query: string) {
  if (!env.KLIPY_API_KEY)
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "GIFs are not set up.",
    });
  const params = new URLSearchParams({
    q: query,
    per_page: "48",
    // The strictest level: G rated only.
    content_filter: "high",
    format_filter: "webp,jpg",
  });
  const response = await fetch(
    `https://api.klipy.com/api/v1/${env.KLIPY_API_KEY}/gifs/search?${params}`,
    { signal: AbortSignal.timeout(8000) },
  );
  // The key is part of the address, so the error must not name it.
  if (!response.ok) throw new Error(`KLIPY answered ${response.status}`);
  return answer.parse(await response.json()).data.data.flatMap((entry) => {
    const gif = item.safeParse(entry).data;
    if (!gif) return [];
    const { md, sm } = gif.file;
    return [
      {
        id: gif.slug,
        title: gif.title,
        url: md.webp.url,
        preview: sm.webp.url,
        still: sm.jpg.url,
        ratio: sm.webp.width / sm.webp.height,
      },
    ];
  });
}

export type Gif = Awaited<ReturnType<typeof searchGifs>>[number];
