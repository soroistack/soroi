import { contactsRouter } from "~/features/contacts/server/router";
import { newslettersRouter } from "~/features/newsletters/server/router";
import { settingsRouter } from "~/features/settings/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  newsletters: newslettersRouter,
  contacts: contactsRouter,
  settings: settingsRouter,
});

export type AppRouter = typeof appRouter;
