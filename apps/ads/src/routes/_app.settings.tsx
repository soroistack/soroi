import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "~/features/settings/components/SettingsPage";

export const Route = createFileRoute("/_app/settings")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.accounts.list.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.budget.get.queryOptions(),
      ),
    ]),
  head: () => ({ meta: [{ title: "Settings · Soroi Ads" }] }),
  component: SettingsPage,
});
