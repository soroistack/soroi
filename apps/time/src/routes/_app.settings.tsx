import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "~/features/billing/components/SettingsPage";
import { requireAdmin } from "~/features/session/require-admin";

export const Route = createFileRoute("/_app/settings")({
  beforeLoad: ({ context }) => requireAdmin(context),
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.billing.rule.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Settings · Soroi Time" }] }),
  component: SettingsPage,
});
