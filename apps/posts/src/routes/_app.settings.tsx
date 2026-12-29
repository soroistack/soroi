import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "~/features/settings/components/SettingsPage";

export const Route = createFileRoute("/_app/settings")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        context.trpc.social.profiles.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.social.brief.queryOptions(),
      ),
      context.queryClient.ensureQueryData(
        context.trpc.social.worker.queryOptions(),
      ),
    ]),
  head: () => ({ meta: [{ title: "Settings · Soroi Posts" }] }),
  component: SettingsPage,
});
