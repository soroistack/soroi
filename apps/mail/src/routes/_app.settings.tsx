import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { SettingsPage } from "~/features/mailbox/components/SettingsPage";
import { GOOGLE_RESULTS } from "~/features/mailbox/google-results";

const results = Object.keys(GOOGLE_RESULTS) as (keyof typeof GOOGLE_RESULTS)[];

export const Route = createFileRoute("/_app/settings")({
  validateSearch: z.object({
    google: z.enum(results).optional().catch(undefined),
  }),
  loader: ({ context: { queryClient, trpc } }) =>
    Promise.all([
      queryClient.ensureQueryData(trpc.mailbox.setup.queryOptions()),
      queryClient.ensureQueryData(trpc.mailbox.storage.queryOptions()),
      queryClient.ensureQueryData(trpc.imports.list.queryOptions()),
      queryClient.ensureQueryData(trpc.threads.labels.queryOptions()),
    ]),
  head: () => ({ meta: [{ title: "Settings · Soroi Mail" }] }),
  component: SettingsPage,
});
