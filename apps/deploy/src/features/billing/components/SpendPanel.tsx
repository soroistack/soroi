import { useSuspenseQuery } from "@tanstack/react-query";
import { SpendCapDialog } from "~/features/billing/components/SpendCapDialog";
import { formatCents } from "~/features/billing/format-money";
import { useTRPC } from "~/platform/trpc-client";
import { Card } from "~/ui/Card";
import { NumberTicker } from "~/ui/NumberTicker";
import { ProgressBar } from "~/ui/ProgressBar";

export function SpendPanel() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.billing.overview.queryOptions());
  const capShare =
    data.spendCapCents > 0
      ? (data.projectedMonthCents / data.spendCapCents) * 100
      : 100;

  return (
    <Card
      brackets
      title="This month"
      description="Billed by the hour, never more than the monthly price. Prices exclude VAT."
      actions={data.canManage ? <SpendCapDialog /> : null}
    >
      <dl className="grid gap-5 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <dt className="text-fg-muted text-sm">Month to date</dt>
          <dd className="font-display text-fg text-[1.625rem] tracking-tight">
            <NumberTicker
              value={data.monthToDateCents}
              format={(cents) => formatCents(Math.round(cents))}
            />
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-fg-muted text-sm">Projected for the month</dt>
          <dd className="font-display text-fg text-[1.625rem] tracking-tight">
            <NumberTicker
              value={data.projectedMonthCents}
              format={(cents) => formatCents(Math.round(cents))}
            />
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-fg-muted text-sm">Spend cap</dt>
          <dd className="font-display text-fg text-[1.625rem] tracking-tight">
            <span className="font-mono tabular-nums">
              {formatCents(data.spendCapCents)}
            </span>
          </dd>
        </div>
      </dl>
      <ProgressBar
        label="Projected spend of the cap"
        showValue
        value={capShare}
        tone={capShare >= 100 ? "danger" : capShare >= 80 ? "flare" : "ion"}
      />
      <p className="text-fg-subtle text-[0.8125rem]">
        Orbit blocks new paid resources when the projected month would pass the
        cap. Running resources keep running.
      </p>
    </Card>
  );
}
