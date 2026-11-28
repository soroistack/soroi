import { createFileRoute } from "@tanstack/react-router";
import { requireViewer } from "~/features/accounts/session";
import { SettingsPage } from "~/features/settings/components/SettingsPage";

export const Route = createFileRoute("/settings")({
  beforeLoad: ({ location }) =>
    requireViewer({ data: { next: location.href } }),
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.accessTokens.list.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Settings · Soroi Analytics" }] }),
  component: SettingsPage,
});
