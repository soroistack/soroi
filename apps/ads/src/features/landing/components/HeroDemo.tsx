import type { DemoCampaign } from "~/features/landing/demo-campaigns";
import { useState } from "react";
import { cn, TrailHero, TrailWord } from "@soroi/ui";
import { paceText, paceTone } from "~/features/budget/components/pace-text";
import { PaceBar } from "~/features/budget/components/PaceBar";
import { DemoCampaignRow } from "~/features/landing/components/DemoCampaignRow";
import { PanelSheet } from "~/features/landing/components/PanelSheet";
import {
  CURRENCY,
  daysLeft,
  demoCampaigns,
  demoPace,
  MONTH_BUDGET,
} from "~/features/landing/demo-campaigns";
import { formatMoney } from "~/features/money/money";

const whole = (cents: number) => formatMoney(cents, CURRENCY, { whole: true });

export function HeroDemo({ signInHref }: { signInHref: string }) {
  const [campaigns, setCampaigns] = useState(demoCampaigns);
  const pace = demoPace(campaigns, MONTH_BUDGET);
  const change = (id: string, next: Partial<DemoCampaign>) =>
    setCampaigns((rows) =>
      rows.map((row) => (row.id === id ? { ...row, ...next } : row)),
    );
  return (
    <TrailHero
      title={
        <>
          Google and Meta ads on <TrailWord>one page</TrailWord>
        </>
      }
      lead="See what every campaign costs and brings in, change its budget or pause it. For now it runs on demo accounts with made-up numbers."
      signInHref={signInHref}
      shown={["hub"]}
    >
      <div data-sheet="hub" className="mx-auto w-full max-w-5xl">
        <PanelSheet className="flex flex-col gap-2 py-6 sm:py-8">
          <div className="flex flex-col gap-4 px-5 sm:px-8">
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
              <div>
                <p className="text-fg-subtle text-sm">
                  A bike shop in April · {daysLeft} days left
                </p>
                <p className="font-display text-title font-medium tracking-tight tabular-nums">
                  {formatMoney(pace.spent, CURRENCY)}{" "}
                  <span className="text-fg-subtle text-lg font-normal">
                    of {whole(MONTH_BUDGET)}
                  </span>
                </p>
              </div>
              <div aria-live="polite" className="sm:text-right">
                <p className={cn("text-sm font-medium", paceTone[pace.state])}>
                  {paceText[pace.state]}
                </p>
                <p className="text-fg-muted text-sm tabular-nums">
                  Up to {whole(pace.forecast)} by the month's end
                </p>
              </div>
            </div>
            <PaceBar
              spent={pace.spent}
              forecast={pace.forecast}
              budget={MONTH_BUDGET}
              tone="accent"
              thick
            />
          </div>
          <ul>
            {campaigns.map((campaign) => (
              <DemoCampaignRow
                key={campaign.id}
                campaign={campaign}
                onChange={(next) => change(campaign.id, next)}
              />
            ))}
          </ul>
        </PanelSheet>
        <p className="text-fg-muted pt-4 text-sm">
          Try it: pause the bikes for kids, and the month fits the budget again.
        </p>
      </div>
    </TrailHero>
  );
}
