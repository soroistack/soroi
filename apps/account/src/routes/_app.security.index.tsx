import { createFileRoute } from "@tanstack/react-router";
import { SecurityPage } from "~/features/security/components/SecurityPage";
import { getSecurity } from "~/features/security/functions";

export const Route = createFileRoute("/_app/security/")({
  loader: () => getSecurity(),
  head: () => ({ meta: [{ title: "Security · Soroi Account" }] }),
  component: SecurityPage,
});
