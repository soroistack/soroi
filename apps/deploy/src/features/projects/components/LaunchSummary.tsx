import type { launchPriceLines } from "~/features/projects/components/launch-form";
import { formatCents } from "~/features/billing/format-money";
import { Button } from "~/ui/Button";
import { NumberTicker } from "~/ui/NumberTicker";

interface LaunchSummaryProps {
  price: ReturnType<typeof launchPriceLines>;
  onReview: () => void;
  reviewing: boolean;
  disabled: boolean;
}

// The live monthly total while the person picks. The review shows the exact plan.
export function LaunchSummary({
  price,
  onReview,
  reviewing,
  disabled,
}: LaunchSummaryProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <span className="text-fg-muted text-sm">Per month</span>
        <span className="font-display text-fg text-[2.25rem] leading-none tracking-tight">
          <NumberTicker
            value={price.monthlyCents}
            format={(cents) => formatCents(Math.round(cents))}
            className="font-display"
          />
        </span>
        <span className="text-fg-subtle text-xs">
          Excl. VAT. Billed by the hour, capped at this price.
        </span>
      </div>
      <dl className="flex flex-col gap-2 text-sm">
        {price.lines.map((line) => (
          <div key={line.label} className="flex justify-between gap-4">
            <dt className="text-fg-muted">{line.label}</dt>
            <dd className="text-fg font-mono tabular-nums">
              {line.note ??
                (line.monthlyCents === null
                  ? "—"
                  : line.monthlyCents === 0
                    ? "Free"
                    : formatCents(line.monthlyCents))}
            </dd>
          </div>
        ))}
      </dl>
      <Button
        variant="primary"
        size="lg"
        onClick={onReview}
        loading={reviewing}
        disabled={disabled}
      >
        Review
      </Button>
      <p className="text-fg-subtle text-[0.8125rem]">
        Nothing happens until you approve the plan on the next screen.
      </p>
    </div>
  );
}
