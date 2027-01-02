import { useState } from "react";
import { addDays } from "~/features/clock/days";
import { shortDay } from "~/features/clock/short-day";
import { DemoChoice } from "~/features/landing/components/DemoChoice";
import { CURRENCY, TODAY } from "~/features/landing/demo-campaigns";
import { formatMoney } from "~/features/money/money";
import { NetworkMark } from "~/features/pages/components/NetworkMark";

const lengths = [3, 7, 14].map((value) => ({ value, text: `${value} days` }));
const budgets = [500, 1_000, 2_000].map((value) => ({
  value,
  text: formatMoney(value, CURRENCY, { whole: true }),
}));

export function BoostDemo() {
  const [days, setDays] = useState(7);
  const [dailyBudget, setDailyBudget] = useState(1_000);
  return (
    <div className="flex flex-col gap-6">
      <div className="bg-raised rounded-control flex flex-col gap-2 p-5">
        <p className="text-fg-muted flex items-center gap-2 text-sm">
          <NetworkMark network="instagram" />
          Kalamaja Rattad · {shortDay(addDays(TODAY, -1))}
        </p>
        <p>
          The gravel bikes are here. Come and ride one on Saturday, we open at
          10.
        </p>
      </div>
      <div className="flex flex-wrap gap-x-8 gap-y-6">
        <DemoChoice
          label="Daily budget"
          options={budgets}
          value={dailyBudget}
          onPick={setDailyBudget}
        />
        <DemoChoice
          label="Runs for"
          options={lengths}
          value={days}
          onPick={setDays}
        />
      </div>
      <p className="text-lg" aria-live="polite">
        {formatMoney(dailyBudget * days, CURRENCY)} in total. It stops by itself
        on {shortDay(addDays(TODAY, days - 1))}.
      </p>
    </div>
  );
}
