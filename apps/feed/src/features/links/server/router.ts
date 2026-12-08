import { z } from "zod/v4";
import { linkPreview } from "~/features/links/server/service";
import { createTRPCRouter, personProcedure } from "~/platform/trpc";

export const linksRouter = createTRPCRouter({
  // The composer asks for the card as soon as a link is pasted. Sharing reads the same row.
  preview: personProcedure
    .input(z.object({ url: z.string().trim().min(1).max(2048) }))
    .mutation(async ({ ctx, input }) => {
      const card = await linkPreview(ctx.db, input.url);
      return {
        id: card.id,
        url: card.url,
        provider: card.provider,
        title: card.title,
        description: card.description,
        siteName: card.siteName,
        author: card.author,
        isVideo: card.isVideo,
        image:
          card.imageWidth && card.imageHeight
            ? { width: card.imageWidth, height: card.imageHeight }
            : null,
      };
    }),
});
