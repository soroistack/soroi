import type { CardStatus, UnpaidStage } from "~/features/billing/billing";
import type { CheckResult } from "~/features/operations/operations";
import { formatCents } from "~/features/billing/format-money";

export interface SpendCapInput {
  paid: boolean;
  planMonthlyCents: number;
  cardStatus: CardStatus;
  unpaidStage: UnpaidStage;
  projectedMonthCents: number;
  spendCapCents: number;
}

// Free plans always pass. A paid plan needs a working card, no invoice unpaid for 7 days or more,
// and room under the monthly spend cap for its full monthly price.
export function decideSpendCap(input: SpendCapInput): CheckResult {
  if (!input.paid) return { ok: true };
  if (input.unpaidStage !== "none" && input.unpaidStage !== "past_due") {
    return {
      ok: false,
      reason:
        "An invoice is unpaid. Pay it or change your card in Soroi Account, under Billing, before you add paid resources.",
    };
  }
  if (input.cardStatus === "none") {
    return {
      ok: false,
      reason:
        "Add a card first. Paid resources need a card in Soroi Account, under Billing.",
    };
  }
  if (input.cardStatus === "failed") {
    return {
      ok: false,
      reason:
        "Your card was declined. Add a new card in Soroi Account, under Billing.",
    };
  }
  const total = input.projectedMonthCents + input.planMonthlyCents;
  if (total > input.spendCapCents) {
    return {
      ok: false,
      reason: `This change would take this month to ${formatCents(total)} (${formatCents(input.projectedMonthCents)} projected + ${formatCents(input.planMonthlyCents)}), over your ${formatCents(input.spendCapCents)} spend cap. Raise the cap or remove something.`,
    };
  }
  return { ok: true };
}
