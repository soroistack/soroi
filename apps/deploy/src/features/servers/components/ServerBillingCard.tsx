import type { ServerDetailData } from "~/features/servers/server-outputs";
import {
  formatCents,
  formatHourlyMillicents,
} from "~/features/billing/format-money";
import { Card } from "~/ui/Card";
import { NumberTicker } from "~/ui/NumberTicker";

export function ServerBillingCard({ server }: { server: ServerDetailData }) {
  const { lines, monthToDateCents } = server.billing;
  const hourly = lines.reduce((sum, line) => sum + line.hourlyMillicents, 0);

  return (
    <Card
      title="Billing"
      description="Excludes VAT. Billed hourly, capped at the monthly price."
    >
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <span className="text-fg-subtle text-xs">This month so far</span>
          <span className="text-fg text-2xl">
            <NumberTicker
              value={monthToDateCents / 100}
              format={(value) => formatCents(Math.round(value * 100))}
            />
          </span>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <span className="text-fg-subtle text-xs">Per month</span>
          <span className="text-fg font-mono tabular-nums">
            {server.monthlyCents === null
              ? "—"
              : formatCents(server.monthlyCents)}
          </span>
          {hourly > 0 ? (
            <span className="text-fg-subtle font-mono text-xs tabular-nums">
              {formatHourlyMillicents(hourly)}
            </span>
          ) : null}
        </div>
      </div>
      {lines.length > 0 ? (
        <dl className="border-line flex flex-col gap-1.5 border-t pt-3 text-sm">
          {lines.map((line) => (
            <div key={line.label} className="flex justify-between gap-4">
              <dt className="text-fg-muted">{line.label}</dt>
              <dd className="text-fg font-mono tabular-nums">
                {formatCents(line.monthlyCents)}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </Card>
  );
}
