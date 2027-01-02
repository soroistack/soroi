import { formatMoney } from "~/features/money/money";

export function costPerResult(
  spend: number,
  results: number,
  currency: string,
) {
  return results > 0 ? formatMoney(Math.round(spend / results), currency) : "-";
}
