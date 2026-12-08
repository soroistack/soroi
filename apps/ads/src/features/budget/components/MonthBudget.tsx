import { cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { paceText, paceTone } from "~/features/budget/components/pace-text";
import { PaceBar } from "~/features/budget/components/PaceBar";
import { useMonth } from "~/features/budget/components/use-month";
import { formatMoney } from "~/features/money/money";
import { platformName } from "~/features/platforms/platform";

// This month at a glance: spent, budget, and where the month ends if nothing changes.
export function MonthBudget() {
  const month = useMonth();
  const money = (cents: number) => formatMoney(cents, month.currency);
  const whole = (cents: number) =>
    formatMoney(cents, month.currency, { whole: true });
  const monthName = new Date(`${month.today}T12:00:00Z`).toLocaleDateString(
    "en-GB",
    { month: "long", timeZone: "UTC" },
  );
  const { total } = month;
  const connected = month.platforms.filter((row) => row.connected);
  return (
    <section className="rounded-panel bg-surface flex flex-col gap-5 p-6">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="flex flex-col gap-1">
          <p className="text-fg-subtle text-sm">
            {monthName} · {Math.ceil(month.daysLeft)} days left
          </p>
          <p className="font-display text-title font-medium tracking-tight">
            <span className="tabular-nums">{money(total.spent)}</span>
            {total.budget > 0 ? (
              <span className="text-fg-subtle text-lg font-normal">
                {" "}
                of {whole(total.budget)}
              </span>
            ) : null}
          </p>
        </div>
        <div className="flex flex-col items-start gap-0.5 sm:items-end">
          <p className={cn("text-sm font-medium", paceTone[total.state])}>
            {paceText[total.state]}
          </p>
          <p className="text-fg-muted text-sm">
            Up to <span className="tabular-nums">{whole(total.forecast)}</span>{" "}
            by the month's end
          </p>
        </div>
      </div>
      <PaceBar
        spent={total.spent}
        forecast={total.forecast}
        budget={total.budget}
        tone="accent"
        thick
      />
      {connected.length > 1 ? (
        <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {connected.map((row) => (
            <li key={row.platform} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium">
                  {platformName[row.platform]}
                </span>
                <span className="text-fg-muted">
                  <span className="text-fg tabular-nums">
                    {money(row.spent)}
                  </span>
                  {row.budget > 0 ? ` of ${whole(row.budget)}` : ""}
                </span>
              </div>
              <PaceBar
                spent={row.spent}
                forecast={row.forecast}
                budget={row.budget}
                tone={row.platform}
              />
              <p className={cn("text-caption", paceTone[row.state])}>
                {paceText[row.state]}
                <span className="text-fg-subtle">
                  {" "}
                  · up to {whole(row.forecast)}
                </span>
              </p>
            </li>
          ))}
        </ul>
      ) : null}
      {total.budget === 0 ? (
        <p className="text-fg-muted text-sm">
          <Link to="/settings" className="text-accent font-medium">
            Set a month budget
          </Link>{" "}
          to see if the month stays in it.
        </p>
      ) : null}
    </section>
  );
}
