import { createFileRoute } from "@tanstack/react-router";
import { BillingPage } from "~/features/billing/components/BillingPage";
import { getBilling } from "~/features/billing/functions";

export const Route = createFileRoute("/_app/billing/")({
  loader: () => getBilling(),
  head: () => ({ meta: [{ title: "Billing · Soroi Account" }] }),
  component: BillingPage,
});
