import { useState } from "react";
import { cn } from "@soroi/ui";
import { MonthChart } from "~/features/budget/components/MonthChart";
import { paceText, paceTone } from "~/features/budget/components/pace-text";
import { PaceBar } from "~/features/budget/components/PaceBar";
import { DemoChoice } from "~/features/landing/components/DemoChoice";
import {
  CURRENCY,
  demoCampaigns,
  demoDays,
  demoPace,
  MONTH_BUDGET,
  TODAY,
} from "~/features/landing/demo-campaigns";
import { formatMoney } from "~/features/money/money";

const budgets = [120_000, MONTH_BUDGET, 160_000].map((value) => ({
  value,
  text: formatMoney(value, CURRENCY, { whole: true }),
}));

export function MonthDemo() {
  const [budget, setBudget] = useState(MONTH_BUDGET);
  const pace = demoPace(demoCampaigns, budget);
  return (
    <div className="flex flex-col gap-6">
      <DemoChoice
        label="Budget for the month"
        options={budgets}
        value={budget}
        onPick={setBudget}
      />
      <div className="flex flex-col gap-2" aria-live="polite">
        <p className="flex flex-wrap justify-between gap-x-4 text-sm">
          <span className={cn("font-medium", paceTone[pace.state])}>
            {paceText[pace.state]}
          </span>
          <span className="text-fg-muted tabular-nums">
            Up to {formatMoney(pace.forecast, CURRENCY, { whole: true })} by the
            month's end
          </span>
        </p>
        <PaceBar
          spent={pace.spent}
          forecast={pace.forecast}
          budget={budget}
          tone="accent"
          thick
        />
      </div>
      <MonthChart
        month={{
          total: { budget },
          days: demoDays,
          today: TODAY,
          currency: CURRENCY,
        }}
      />
    </div>
  );
}
