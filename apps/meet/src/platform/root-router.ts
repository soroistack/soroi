import { meetingsRouter } from "~/features/meetings/server/router";
import { notesRouter } from "~/features/notes/server/router";
import { roomRouter } from "~/features/room/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  meetings: meetingsRouter,
  notes: notesRouter,
  room: roomRouter,
});

export type AppRouter = typeof appRouter;
