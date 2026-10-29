import type { UnpaidStage } from "~/features/billing/billing";

const DAY_MS = 24 * 60 * 60 * 1000;

// Days after the first failed payment when each stage starts.
export const UNPAID_STAGE_DAYS = {
  blocked: 7,
  power_off: 14,
  delete: 30,
} as const;

// Where an unpaid workspace stands. Paid actions are blocked 7 days after the first failed payment.
// After 14 days its servers are powered off. After 30 days its data is deleted.
export function unpaidStage(pastDueSince: Date | null, now: Date): UnpaidStage {
  if (!pastDueSince) return "none";
  const days = (now.getTime() - pastDueSince.getTime()) / DAY_MS;
  if (days >= UNPAID_STAGE_DAYS.delete) return "delete";
  if (days >= UNPAID_STAGE_DAYS.power_off) return "power_off";
  if (days >= UNPAID_STAGE_DAYS.blocked) return "blocked";
  return "past_due";
}

export const UNPAID_STAGE_LABELS: Record<UnpaidStage, string> = {
  none: "Paid up",
  past_due: "Past due",
  blocked: "Past due 7+ days",
  power_off: "Servers powered off",
  delete: "Scheduled for deletion",
};
