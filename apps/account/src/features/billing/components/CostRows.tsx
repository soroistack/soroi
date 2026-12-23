import { formatCents } from "~/ui/format-money";
import { SettingRow } from "~/ui/SettingRow";

type Cost = { app: string; soFarCents: number; fullMonthCents: number };

export function CostRows({
  costs,
  complete,
}: {
  costs: Cost[];
  complete: boolean;
}) {
  const total = {
    app: "Total",
    soFarCents: costs.reduce((sum, cost) => sum + cost.soFarCents, 0),
    fullMonthCents: costs.reduce((sum, cost) => sum + cost.fullMonthCents, 0),
  };
  const rows = complete && costs.length > 1 ? [...costs, total] : costs;
  return rows.map((cost) => (
    <SettingRow
      key={cost.app}
      label={cost === total ? "Total" : `Soroi ${cost.app}`}
      value={
        cost.fullMonthCents === cost.soFarCents
          ? null
          : `About ${formatCents(cost.fullMonthCents)} for the whole month`
      }
      action={
        <span className="text-sm font-medium tabular-nums">
          {formatCents(cost.soFarCents)}
        </span>
      }
    />
  ));
}
