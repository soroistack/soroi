import type { CampaignDetailData } from "~/platform/router-types";
import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { ForecastNote } from "~/features/budget/components/ForecastNote";
import { useMonth } from "~/features/budget/components/use-month";
import { forecastEffect } from "~/features/budget/forecast-effect";
import { useCampaignChange } from "~/features/campaigns/components/use-campaign-change";
import { formatMoney, parseMoney } from "~/features/money/money";

// The daily budget, editable in place. While typing, it shows what the new budget does to the month.
export function BudgetControl({ data }: { data: CampaignDetailData }) {
  const month = useMonth();
  const { setBudget } = useCampaignChange();
  const current = data.campaign.dailyBudget;
  const [text, setText] = useState<string | null>(null);
  const cents = text === null ? null : parseMoney(text);
  const effect =
    cents !== null && data.campaign.status === "active"
      ? forecastEffect(month, data.account.platform, cents - current)
      : null;

  if (text === null) {
    return (
      <div className="flex flex-col gap-1">
        <p className="text-fg-subtle text-sm">Daily budget</p>
        <button
          type="button"
          onClick={() => setText((current / 100).toFixed(2))}
          className="hover:text-accent cursor-pointer text-left text-2xl font-medium tabular-nums transition-colors"
          title="Change the daily budget"
        >
          {formatMoney(current, data.currency)}
        </button>
      </div>
    );
  }

  function save() {
    if (cents === null || cents < 100) return;
    setBudget.mutate(
      {
        accountId: data.account.id,
        campaignId: data.campaign.id,
        dailyBudget: cents,
      },
      { onSuccess: () => setText(null) },
    );
  }

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <label className="text-fg-subtle text-sm" htmlFor="daily-budget">
        Daily budget in {data.currency}
      </label>
      <div className="flex gap-2">
        <input
          id="daily-budget"
          autoFocus
          inputMode="decimal"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setText(null);
          }}
          aria-invalid={cents === null || cents < 100}
          className={cn(inputClasses, "h-10 w-36 tabular-nums")}
        />
        <Button
          type="submit"
          variant="primary"
          disabled={cents === null || cents < 100 || setBudget.isPending}
        >
          Save
        </Button>
        <Button type="button" variant="ghost" onClick={() => setText(null)}>
          Cancel
        </Button>
      </div>
      {effect ? (
        <ForecastNote effect={effect} currency={data.currency} />
      ) : null}
    </form>
  );
}
