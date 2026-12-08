import { createFileRoute } from "@tanstack/react-router";
import { PaymentDetailsPage } from "~/features/payments/components/PaymentDetailsPage";

export const Route = createFileRoute("/_app/details")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.payments.mine.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Payment details · Soroi Split" }] }),
  component: PaymentDetailsPage,
});
