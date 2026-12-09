import type { ServerDetailData } from "~/features/servers/server-outputs";
import {
  formatCents,
  formatHourlyMillicents,
} from "~/features/billing/format-money";
import { useT } from "~/features/i18n/use-t";
import { Card } from "~/ui/Card";
import { NumberTicker } from "~/ui/NumberTicker";
import { useFormat } from "~/features/i18n/use-t";

export function ServerBillingCard({ server }: { server: ServerDetailData }) {
  const format = useFormat();
  const t = useT();
  const { lines, monthToDateCents } = server.billing;
  const hourly = lines.reduce((sum, line) => sum + line.hourlyMillicents, 0);

  return (
    <Card
      title={t("servers.serverBillingCard.billing")}
      description={t("servers.serverBillingCard.excludesVatBilledHourly")}
    >
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <span className="text-fg-subtle text-xs">
            {t("servers.serverBillingCard.thisMonthSoFar")}
          </span>
          <span className="text-fg text-2xl">
            <NumberTicker
              value={monthToDateCents / 100}
              format={(value) => format.money(Math.round(value * 100))}
            />
          </span>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <span className="text-fg-subtle text-xs">
            {t("servers.serverBillingCard.perMonth")}
          </span>
          <span className="text-fg font-mono tabular-nums">
            {server.monthlyCents === null
              ? "—"
              : format.money(server.monthlyCents)}
          </span>
          {hourly > 0 ? (
            <span className="text-fg-subtle font-mono text-xs tabular-nums">
              {format.perHour(hourly)}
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
                {format.money(line.monthlyCents)}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </Card>
  );
}
