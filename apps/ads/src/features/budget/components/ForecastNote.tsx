import type { ForecastEffect } from "~/features/budget/forecast-effect";
import { cn } from "@soroi/ui";
import { formatMoney } from "~/features/money/money";
import { platformName } from "~/features/platforms/platform";

export function ForecastNote({
  effect,
  currency,
}: {
  effect: ForecastEffect;
  currency: string;
}) {
  const money = (cents: number) =>
    formatMoney(cents, currency, { whole: true });
  return (
    <p
      className={cn(
        "text-caption",
        effect.over ? "text-warn" : "text-fg-muted",
      )}
    >
      {platformName[effect.platform]} this month: up to{" "}
      <span className="tabular-nums">{money(effect.before)}</span> →{" "}
      <span className="text-fg font-medium tabular-nums">
        {money(effect.after)}
      </span>
      {effect.budget > 0 ? (
        <>
          {" "}
          of {money(effect.budget)}
          {effect.over
            ? `, ${money(effect.after - effect.budget)} over the budget`
            : ""}
        </>
      ) : null}
      .
    </p>
  );
}
