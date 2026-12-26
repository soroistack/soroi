import { meetingsRouter } from "~/features/meetings/server/router";
import { roomRouter } from "~/features/room/server/router";
import { summaryRouter } from "~/features/summary/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  meetings: meetingsRouter,
  room: roomRouter,
  summary: summaryRouter,
});

export type AppRouter = typeof appRouter;
