import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "~/features/inbox/components/SettingsPage";

export const Route = createFileRoute("/_app/settings")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(context.trpc.inbox.get.queryOptions()),
  head: () => ({ meta: [{ title: "Settings · Soroi Support" }] }),
  component: SettingsPage,
});
