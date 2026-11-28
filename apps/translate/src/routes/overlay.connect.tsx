import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { requireUser } from "~/features/accounts/session-guards";
import { OverlayConnectPage } from "~/features/overlay/components/OverlayConnectPage";

export const Route = createFileRoute("/overlay/connect")({
  validateSearch: z.object({ project: z.string(), origin: z.string() }),
  beforeLoad: async ({ location }) =>
    requireUser({ data: { redirect: location.href } }),
  loaderDeps: ({ search }) => ({ project: search.project }),
  loader: ({ context, deps }) =>
    context.queryClient.ensureQueryData(
      context.trpc.projects.get.queryOptions({ project: deps.project }),
    ),
  head: () => ({
    meta: [{ title: "Edit texts in your app · Soroi Translate" }],
  }),
  component: OverlayConnectPage,
});
