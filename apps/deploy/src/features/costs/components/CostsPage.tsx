import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Receipt, Rocket } from "lucide-react";
import { accountUrl } from "~/features/accounts/accounts";
import { formatCents } from "~/features/billing/format-money";
import { OBJECT_STORAGE_PRICING_URL } from "~/features/buckets/buckets";
import { OtherCostRow } from "~/features/costs/components/OtherCostRow";
import { ServerCostRow } from "~/features/costs/components/ServerCostRow";
import { findLocation } from "~/features/locations/locations";
import { useCanManage } from "~/features/workspaces/components/use-can-manage";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { buttonVariants } from "~/ui/button-variants";
import { Card } from "~/ui/Card";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

const NOTE =
  "Estimate from current list prices, excluding VAT. Servers are billed by the hour, capped at the monthly price. Your invoice is the final word.";

export function CostsPage() {
  const trpc = useTRPC();
  const canManage = useCanManage();
  const { data } = useSuspenseQuery(trpc.costs.overview.queryOptions());
  const { prices, bucketCount, dokkrServer } = data;
  const buckets = bucketCount ?? 0;
  const priced = prices
    ? prices.servers.length + prices.others.length > 0 || dokkrServer !== null
    : false;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Costs"
        description="What your cloud resources cost per month, excluding VAT."
        actions={
          canManage ? (
            <a
              href={accountUrl("/billing")}
              className={buttonVariants({ variant: "secondary" })}
            >
              Card and invoices
            </a>
          ) : null
        }
      />
      {prices === null ? (
        <Alert tone="info">
          Prices are unavailable right now, so Soroi Deploy cannot add up your
          costs. Try again in a few minutes.
        </Alert>
      ) : null}
      {prices && !priced && buckets === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={Receipt}
            title="Nothing to pay for yet"
            description="Servers, extra disks and IP addresses show up here with their monthly price."
            action={
              <Link
                to="/servers/new"
                className={buttonVariants({ variant: "primary" })}
              >
                <Rocket />
                Launch server
              </Link>
            }
          />
        </GlassPanel>
      ) : null}
      {prices && priced ? (
        <>
          <GlassPanel brackets className="flex flex-col gap-2 p-4 sm:p-5">
            <div className="flex items-end justify-between gap-4">
              <span className="text-fg-muted text-sm">Total per month</span>
              <span className="text-fg font-mono text-2xl tabular-nums sm:text-3xl">
                {formatCents(
                  prices.totalCents + (dokkrServer?.monthlyCents ?? 0),
                )}
              </span>
            </div>
            <p className="text-fg-subtle text-xs">{NOTE}</p>
            {prices.unpricedCount > 0 ? (
              <p className="text-fg-subtle text-xs">
                {prices.unpricedCount === 1
                  ? "1 item is not in the price list and is left out."
                  : `${prices.unpricedCount} items are not in the price list and are left out.`}
              </p>
            ) : null}
          </GlassPanel>
          {dokkrServer ? (
            <Card
              title="Soroi Deploy itself"
              description="The server Soroi Deploy runs on. Only you see it."
            >
              <div className="flex items-start justify-between gap-4">
                <span className="text-fg-subtle font-mono text-xs">
                  {dokkrServer.serverType.toUpperCase()} ·{" "}
                  {findLocation(dokkrServer.location)?.city ??
                    dokkrServer.location}{" "}
                  ({dokkrServer.location})
                </span>
                <span className="text-fg shrink-0 font-mono tabular-nums">
                  {dokkrServer.monthlyCents === null
                    ? "Not in the price list"
                    : formatCents(dokkrServer.monthlyCents)}
                </span>
              </div>
            </Card>
          ) : null}
          {prices.servers.length > 0 ? (
            <Card title="Servers">
              <ul className="divide-line flex flex-col divide-y">
                {prices.servers.map((server) => (
                  <ServerCostRow key={server.id} server={server} />
                ))}
              </ul>
            </Card>
          ) : null}
          {prices.others.length > 0 ? (
            <Card title="Other resources">
              <ul className="divide-line flex flex-col divide-y">
                {prices.others.map((row) => (
                  <OtherCostRow key={row.id} row={row} />
                ))}
              </ul>
            </Card>
          ) : null}
        </>
      ) : null}
      {buckets > 0 ? (
        <Card title="Object Storage">
          <p className="text-fg-muted text-sm">
            {buckets} {buckets === 1 ? "bucket" : "buckets"} · billed
            separately.{" "}
            <a
              href={OBJECT_STORAGE_PRICING_URL}
              target="_blank"
              rel="noreferrer"
              className="text-fg hover:text-ion underline underline-offset-4"
            >
              See Object Storage prices
            </a>
          </p>
        </Card>
      ) : null}
    </div>
  );
}
