import { calendarsRouter } from "~/features/calendars/server/router";
import { eventsRouter } from "~/features/events/server/router";
import { importRouter } from "~/features/import/server/router";
import { placesRouter } from "~/features/places/server/router";
import { tasksRouter } from "~/features/tasks/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  calendars: calendarsRouter,
  events: eventsRouter,
  import: importRouter,
  places: placesRouter,
  tasks: tasksRouter,
});

export type AppRouter = typeof appRouter;
