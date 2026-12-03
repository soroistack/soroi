import { calendarsRouter } from "~/features/calendars/server/router";
import { eventsRouter } from "~/features/events/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  calendars: calendarsRouter,
  events: eventsRouter,
});

export type AppRouter = typeof appRouter;
