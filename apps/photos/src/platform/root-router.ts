import { albumsRouter } from "~/features/albums/server/router";
import { mediaRouter } from "~/features/media/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  media: mediaRouter,
  albums: albumsRouter,
});

export type AppRouter = typeof appRouter;
