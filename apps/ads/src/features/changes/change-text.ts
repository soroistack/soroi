import type { ChangeValue } from "~/features/changes/change";
import { formatMoney } from "~/features/money/money";

// One line that says what a change does, e.g. "Daily budget €30.00 → €45.00".
export function changeText(
  before: ChangeValue | null,
  after: ChangeValue,
  currency: string,
) {
  if (after.kind === "budget") {
    const from =
      before?.kind === "budget"
        ? `${formatMoney(before.dailyBudget, currency)} → `
        : "";
    return `Daily budget ${from}${formatMoney(after.dailyBudget, currency)}`;
  }
  if (after.kind === "status") {
    return after.status === "active"
      ? "Resume the campaign"
      : "Pause the campaign";
  }
  return `New ad “${after.headline}”`;
}

// The change in active daily budget, for the forecast. A new ad shares the campaign's budget.
export function dailyDelta(
  before: ChangeValue | null,
  after: ChangeValue,
  campaign: { status: "active" | "paused"; dailyBudget: number },
) {
  if (after.kind === "budget" && before?.kind === "budget") {
    return campaign.status === "active"
      ? after.dailyBudget - before.dailyBudget
      : 0;
  }
  if (after.kind === "status" && after.status !== campaign.status) {
    return after.status === "active"
      ? campaign.dailyBudget
      : -campaign.dailyBudget;
  }
  return 0;
}
