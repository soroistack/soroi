import { documentsRouter } from "~/features/documents/server/router";
import { signingRouter } from "~/features/signing/server/router";
import { createTRPCRouter } from "~/platform/trpc";

export const appRouter = createTRPCRouter({
  documents: documentsRouter,
  signing: signingRouter,
});

export type AppRouter = typeof appRouter;
