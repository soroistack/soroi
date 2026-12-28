import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { SettingsPage } from "~/features/mailbox/components/SettingsPage";
import { GOOGLE_RESULTS } from "~/features/mailbox/google-results";

const results = Object.keys(GOOGLE_RESULTS) as (keyof typeof GOOGLE_RESULTS)[];

export const Route = createFileRoute("/_app/mail/$box/settings")({
  validateSearch: z.object({
    google: z.enum(results).optional().catch(undefined),
  }),
  loader: ({ context: { queryClient, trpc }, params }) => {
    const box = Number(params.box);
    return Promise.all([
      queryClient.ensureQueryData(trpc.mailbox.storage.queryOptions({ box })),
      queryClient.ensureQueryData(trpc.imports.list.queryOptions({ box })),
    ]);
  },
  head: () => ({ meta: [{ title: "Settings · Soroi Mail" }] }),
  component: SettingsPage,
});
