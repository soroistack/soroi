import { z } from "zod/v4";
import { searchGifs } from "~/features/gifs/server/klipy";
import { createTRPCRouter, memberProcedure } from "~/platform/trpc";

export const gifsRouter = createTRPCRouter({
  search: memberProcedure
    .input(z.object({ query: z.string().trim().min(1).max(100) }))
    .query(({ input }) => searchGifs(input.query)),
});
