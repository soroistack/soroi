import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "~/features/mailbox/components/SettingsPage";

export const Route = createFileRoute("/_app/mail/$box/settings/")({
  head: () => ({ meta: [{ title: "Settings · Soroi Mail" }] }),
  component: SettingsPage,
});
