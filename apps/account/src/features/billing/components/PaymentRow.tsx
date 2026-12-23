import type { BillingSummary } from "@soroi/suite/billing";
import { Badge } from "~/ui/Badge";
import { formatDate } from "~/ui/format-date";
import { SettingRow } from "~/ui/SettingRow";

export function PaymentRow({
  card,
  pastDueSince,
}: Pick<BillingSummary, "card" | "pastDueSince">) {
  const brand = card.brand
    ? card.brand.charAt(0).toUpperCase() + card.brand.slice(1)
    : "Card";
  return (
    <SettingRow
      label="Card"
      value={card.last4 ? `${brand} ending in ${card.last4}` : "No card"}
      action={
        pastDueSince ? (
          <Badge tone="danger">Unpaid since {formatDate(pastDueSince)}</Badge>
        ) : card.status === "failed" ? (
          <Badge tone="danger">Declined</Badge>
        ) : null
      }
    />
  );
}
