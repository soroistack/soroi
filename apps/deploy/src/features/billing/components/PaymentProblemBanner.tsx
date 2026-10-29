import { useSuspenseQuery } from "@tanstack/react-query";
import { UNPAID_STAGE_DAYS } from "~/features/billing/unpaid-stage";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";

export function PaymentProblemBanner() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.billing.overview.queryOptions());
  if (data.paymentState === "ok") return null;

  const consequence =
    data.unpaidStage === "delete"
      ? "Your resources are scheduled for deletion."
      : data.unpaidStage === "power_off"
        ? `Your servers are powered off. After ${UNPAID_STAGE_DAYS.delete} days unpaid, their data is deleted.`
        : data.unpaidStage === "blocked"
          ? `New paid resources are blocked. After ${UNPAID_STAGE_DAYS.power_off} days unpaid, servers are powered off.`
          : `After ${UNPAID_STAGE_DAYS.blocked} days unpaid, new paid resources are blocked.`;

  return (
    <Alert>
      Your last invoice is unpaid. {consequence} Add a working card to pay it.
    </Alert>
  );
}
