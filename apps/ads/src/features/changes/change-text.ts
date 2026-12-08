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
  if (after.kind === "boost") {
    return `Boost for ${after.days} ${after.days === 1 ? "day" : "days"} with ${formatMoney(after.dailyBudget, currency)} a day`;
  }
  return `New ad “${after.headline}”`;
}
