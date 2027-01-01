import { createFileRoute } from "@tanstack/react-router";
import { sessionQuery } from "~/features/session/functions";
import { SettingsPage } from "~/features/settings/components/SettingsPage";

export const Route = createFileRoute("/settings")({
  loader: ({ context }) => context.queryClient.ensureQueryData(sessionQuery),
  head: () => ({ meta: [{ title: "Settings · Soroi Map" }] }),
  component: SettingsPage,
});
