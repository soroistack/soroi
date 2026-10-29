import type {
  CardStatus,
  PaymentState,
  UnpaidStage,
} from "~/features/billing/billing";
import type { CheckResult } from "~/features/operations/operations";
import { formatCents } from "~/features/billing/format-money";

export interface SpendCapInput {
  paid: boolean;
  planMonthlyCents: number;
  cardStatus: CardStatus;
  paymentState: PaymentState;
  unpaidStage: UnpaidStage;
  projectedMonthCents: number;
  spendCapCents: number;
}

// Free plans always pass. A paid plan needs a working card, no invoice unpaid for 7 days or more,
// and room under the monthly spend cap for its full monthly price.
export function decideSpendCap(input: SpendCapInput): CheckResult {
  if (!input.paid) return { ok: true };
  if (
    input.paymentState === "suspended" ||
    (input.unpaidStage !== "none" && input.unpaidStage !== "past_due")
  ) {
    return {
      ok: false,
      reason:
        "An invoice is unpaid. Pay it or update your card in Billing before you add paid resources.",
    };
  }
  if (input.cardStatus === "none") {
    return {
      ok: false,
      reason: "Add a card first. Paid resources need a card in Billing.",
    };
  }
  if (input.cardStatus === "failed") {
    return {
      ok: false,
      reason: "Your card was declined. Add a new card in Billing.",
    };
  }
  const total = input.projectedMonthCents + input.planMonthlyCents;
  if (total > input.spendCapCents) {
    return {
      ok: false,
      reason: `This change would take this month to ${formatCents(total)} (${formatCents(input.projectedMonthCents)} projected + ${formatCents(input.planMonthlyCents)}), over your ${formatCents(input.spendCapCents)} spend cap. Raise the cap in Billing or remove something.`,
    };
  }
  return { ok: true };
}
