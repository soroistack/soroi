import type { SpaceProcedure } from "~/platform/trpc";
import { z } from "zod/v4";
import { searchGifs } from "~/features/gifs/server/klipy";
import { createTRPCRouter } from "~/platform/trpc";

export const gifsRouter = (procedure: SpaceProcedure) =>
  createTRPCRouter({
    search: procedure
      .input(z.object({ query: z.string().trim().min(1).max(100) }))
      .query(({ input }) => searchGifs(input.query)),
  });
