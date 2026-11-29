import { createFileRoute } from "@tanstack/react-router";
import { AppsPage } from "~/features/apps/components/AppsPage";
import { getTwoFactorStatus } from "~/features/security/functions";

export const Route = createFileRoute("/_app/")({
  loader: () => getTwoFactorStatus(),
  head: () => ({ meta: [{ title: "Your apps · Soroi Account" }] }),
  component: AppsPage,
});
