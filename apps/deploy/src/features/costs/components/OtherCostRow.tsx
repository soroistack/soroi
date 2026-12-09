import type { MessageKey } from "~/features/i18n/messages";
import type { OtherCostView } from "~/features/costs/cost-types";
import { formatCents } from "~/features/billing/format-money";
import { useFormat } from "~/features/i18n/use-t";
import { useT } from "~/features/i18n/use-t";

const KIND_LABELS: Record<OtherCostView["kind"], MessageKey> = {
  volume: "costs.otherCostRow.extraDisk",
  primary_ip: "costs.otherCostRow.primaryIp",
  floating_ip: "costs.otherCostRow.floatingIp",
  load_balancer: "costs.otherCostRow.loadBalancer",
  snapshot: "costs.otherCostRow.snapshot",
};

export function OtherCostRow({ row }: { row: OtherCostView }) {
  const t = useT();
  const format = useFormat();
  return (
    <li className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-fg truncate text-sm">
          {t(KIND_LABELS[row.kind])}{" "}
          <span className="font-medium">{row.name}</span>
        </span>
        <span className="text-fg-subtle truncate font-mono text-xs">
          {row.detail}
        </span>
      </div>
      <span className="text-fg shrink-0 font-mono text-sm tabular-nums">
        {row.monthlyCents === null ? "—" : format.money(row.monthlyCents)}
      </span>
    </li>
  );
}
