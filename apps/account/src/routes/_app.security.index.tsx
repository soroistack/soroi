import { createFileRoute } from "@tanstack/react-router";
import { SecurityPage } from "~/features/security/components/SecurityPage";
import { getTwoFactorStatus } from "~/features/security/functions";

export const Route = createFileRoute("/_app/security/")({
  loader: () => getTwoFactorStatus(),
  head: () => ({ meta: [{ title: "Security · Soroi Account" }] }),
  component: SecurityPage,
});
