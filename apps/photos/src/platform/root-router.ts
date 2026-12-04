import { albumsRouter } from "~/features/albums/server/router";
import { mediaRouter } from "~/features/media/server/router";
import { privateRouter } from "~/features/private/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  media: mediaRouter,
  albums: albumsRouter,
  private: privateRouter,
});

export type AppRouter = typeof appRouter;
