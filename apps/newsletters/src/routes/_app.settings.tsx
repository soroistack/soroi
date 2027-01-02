import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "~/features/settings/components/SettingsPage";

export const Route = createFileRoute("/_app/settings")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.settings.get.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Settings · Soroi Newsletters" }] }),
  component: SettingsPage,
});
