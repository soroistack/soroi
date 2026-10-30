import { ProgressBar } from "~/ui/ProgressBar";

const dollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

interface BudgetMeterProps {
  spentCents: number;
  budgetCents: number;
}

export function BudgetMeter({ spentCents, budgetCents }: BudgetMeterProps) {
  const percent =
    budgetCents === 0 ? 100 : Math.min(100, (spentCents / budgetCents) * 100);
  const tone = percent >= 100 ? "danger" : percent >= 80 ? "flare" : "plasma";
  return (
    <div className="flex items-center gap-3">
      <ProgressBar
        value={percent}
        tone={tone}
        label="Assistant budget used this month"
        className="flex-1"
      />
      <span className="text-fg-subtle shrink-0 font-mono text-xs tabular-nums">
        {dollars.format(spentCents / 100)} / {dollars.format(budgetCents / 100)}{" "}
        <span className="font-sans">this month</span>
      </span>
    </div>
  );
}
