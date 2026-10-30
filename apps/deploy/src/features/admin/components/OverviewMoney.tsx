import type { PlatformOverview } from "~/features/admin/admin-types";
import { OverviewSection } from "~/features/admin/components/OverviewSection";
import { formatCents } from "~/features/billing/format-money";
import { Badge } from "~/ui/Badge";
import { GlassPanel } from "~/ui/GlassPanel";

const KIND_LABELS: Record<string, string> = {
  server: "Servers",
  server_backup: "Server backups",
  primary_ipv4: "Primary IPv4",
  primary_ipv6: "Primary IPv6",
  floating_ip: "Floating IPs",
  volume: "Volumes",
  load_balancer: "Load balancers",
  snapshot: "Snapshots",
  database_server: "Managed databases",
  storage_box: "Storage Boxes",
};

function percent(part: number, whole: number) {
  return whole > 0 ? `${((part / whole) * 100).toFixed(1)} %` : "–";
}

const STRIPE_LABELS = {
  stripe: { label: "Stripe configured", tone: "ion" },
  test: { label: "Test card (development)", tone: "flare" },
  unavailable: { label: "No card payments", tone: "danger" },
} as const;

export function OverviewMoney({ money }: { money: PlatformOverview["money"] }) {
  const stripe = STRIPE_LABELS[money.stripe.mode];
  const { lastMonth, domains, margin } = money;

  return (
    <OverviewSection
      id="money"
      title="Money"
      description={`Usage ledger for ${money.month}, excl. VAT. Hetzner cost is the net price stored when each interval opened.`}
    >
      <div className="grid gap-3 lg:grid-cols-[3fr_2fr]">
        <GlassPanel className="overflow-x-auto p-5">
          <h3 className="text-fg mb-3 text-sm font-medium">
            Margin by line, month to date
          </h3>
          <table className="w-full text-sm">
            <thead className="text-fg-subtle text-left text-xs">
              <tr>
                <th className="pb-2 font-normal">Line</th>
                <th className="pb-2 text-right font-normal">Revenue</th>
                <th className="pb-2 text-right font-normal">Hetzner cost</th>
                <th className="pb-2 text-right font-normal">Margin</th>
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {margin.kinds.length === 0 ? (
                <tr>
                  <td colSpan={4} className="text-fg-muted py-2 font-sans">
                    No usage this month.
                  </td>
                </tr>
              ) : null}
              {margin.kinds.map((kind) => (
                <tr key={kind.kind} className="border-line border-t">
                  <td className="py-2 font-sans">
                    {KIND_LABELS[kind.kind] ?? kind.kind}
                    {kind.estimated ? (
                      <span className="text-fg-subtle ml-2 text-xs">
                        estimated
                      </span>
                    ) : null}
                  </td>
                  <td className="py-2 text-right">
                    {formatCents(kind.revenueCents)}
                  </td>
                  <td className="py-2 text-right">
                    {formatCents(kind.costCents)}
                  </td>
                  <td className="py-2 text-right">
                    {formatCents(kind.marginCents)}{" "}
                    <span className="text-fg-subtle text-xs">
                      {percent(kind.marginCents, kind.revenueCents)}
                    </span>
                  </td>
                </tr>
              ))}
              <tr className="border-line-strong border-t">
                <td className="py-2 font-sans font-medium">Total</td>
                <td className="py-2 text-right">
                  {formatCents(margin.revenueCents)}
                </td>
                <td className="py-2 text-right">
                  {formatCents(margin.costCents)}
                </td>
                <td className="py-2 text-right">
                  {formatCents(margin.marginCents)}{" "}
                  <span className="text-fg-subtle text-xs">
                    {percent(margin.marginCents, margin.revenueCents)}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
          {margin.estimated ? (
            <p className="text-fg-subtle mt-3 text-xs">
              Estimated lines opened before Orbit stored net prices. Their cost
              uses the current markup.
            </p>
          ) : null}
        </GlassPanel>
        <GlassPanel className="flex flex-col gap-4 p-5">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
            <div>
              <dt className="text-fg-muted text-xs">Month to date</dt>
              <dd className="font-mono text-sm tabular-nums">
                {formatCents(money.monthToDateCents)}
              </dd>
            </div>
            <div>
              <dt className="text-fg-muted text-xs">Projected month</dt>
              <dd className="font-mono text-sm tabular-nums">
                {formatCents(money.projectedCents)}
              </dd>
            </div>
            <div>
              <dt className="text-fg-muted text-xs">
                Invoices {lastMonth.month} paid
              </dt>
              <dd className="font-mono text-sm tabular-nums">
                {lastMonth.paid.count} · {formatCents(lastMonth.paid.cents)}
              </dd>
            </div>
            <div>
              <dt className="text-fg-muted text-xs">
                Invoices {lastMonth.month} failed
              </dt>
              <dd className="font-mono text-sm tabular-nums">
                {lastMonth.failed.count} · {formatCents(lastMonth.failed.cents)}
              </dd>
            </div>
            <div>
              <dt className="text-fg-muted text-xs">
                Invoices {lastMonth.month} open
              </dt>
              <dd className="font-mono text-sm tabular-nums">
                {lastMonth.open.count} · {formatCents(lastMonth.open.cents)}
              </dd>
            </div>
            <div>
              <dt className="text-fg-muted text-xs">Domains this month</dt>
              <dd className="font-mono text-sm tabular-nums">
                {domains.thisMonth.invoices} ·{" "}
                {formatCents(domains.thisMonth.cents)}
              </dd>
            </div>
            <div>
              <dt className="text-fg-muted text-xs">Domains last month</dt>
              <dd className="font-mono text-sm tabular-nums">
                {domains.lastMonth.invoices} ·{" "}
                {formatCents(domains.lastMonth.cents)}
              </dd>
            </div>
          </dl>
          <div className="border-line flex flex-wrap items-center gap-2 border-t pt-4">
            <Badge tone={stripe.tone}>{stripe.label}</Badge>
            {money.stripe.mode === "stripe" ? (
              <Badge tone={money.stripe.live ? "ion" : "flare"}>
                {money.stripe.live ? "Live keys" : "Test keys"}
              </Badge>
            ) : null}
            {money.stripe.mode === "stripe" && !money.stripe.webhook ? (
              <Badge tone="danger">No webhook secret</Badge>
            ) : null}
          </div>
        </GlassPanel>
      </div>
    </OverviewSection>
  );
}
