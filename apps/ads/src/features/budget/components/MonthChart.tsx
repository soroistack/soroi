import type { MonthData } from "~/platform/router-types";
import { cn } from "@soroi/ui";
import { shortDay } from "~/features/clock/short-day";
import { formatMoney } from "~/features/money/money";

// Spend per day of this month, Google and Meta stacked. The line is the budget split evenly
// over the days: bars above it spend faster than the budget allows. Days to come stay empty.
export function MonthChart({
  month,
}: {
  month: Pick<MonthData, "days" | "today" | "currency"> & {
    total: Pick<MonthData["total"], "budget">;
  };
}) {
  const daily = month.total.budget / month.days.length;
  const top = Math.max(
    ...month.days.map((day) => day.google + day.meta),
    daily * 1.25,
    1,
  );
  const first = month.days[0]?.day ?? month.today;
  const last = month.days.at(-1)?.day ?? month.today;
  return (
    <figure className="flex flex-col gap-1.5">
      <div
        className="relative flex h-20 items-end gap-0.5"
        role="img"
        aria-label="Spend per day this month"
      >
        {month.days.map((day) => {
          const future = day.day > month.today;
          const total = day.google + day.meta;
          return (
            <div
              key={day.day}
              title={
                future
                  ? shortDay(day.day)
                  : `${shortDay(day.day)}: ${formatMoney(total, month.currency)}`
              }
              className={cn(
                "flex h-full flex-1 flex-col justify-end",
                day.day === month.today && "opacity-50",
              )}
            >
              {future ? (
                <div className="bg-raised h-0.5 w-full rounded-full" />
              ) : (
                <>
                  <div
                    className="bg-meta w-full rounded-t-xs"
                    style={{ height: `${(day.meta / top) * 100}%` }}
                  />
                  <div
                    className={cn(
                      "bg-google w-full",
                      day.meta === 0 && "rounded-t-xs",
                    )}
                    style={{ height: `${(day.google / top) * 100}%` }}
                  />
                </>
              )}
            </div>
          );
        })}
        {daily > 0 ? (
          <div
            aria-hidden
            className="border-fg-subtle/50 pointer-events-none absolute inset-x-0 border-t border-dashed"
            style={{ bottom: `${(daily / top) * 100}%` }}
          />
        ) : null}
      </div>
      <figcaption className="text-fg-subtle text-caption flex flex-wrap items-center justify-between gap-x-3 whitespace-nowrap">
        <span>{shortDay(first)}</span>
        <span className="flex items-center gap-3 max-sm:order-last max-sm:w-full">
          <span className="flex items-center gap-1.5">
            <span className="bg-google size-2 rounded-full" />
            Google
          </span>
          <span className="flex items-center gap-1.5">
            <span className="bg-meta size-2 rounded-full" />
            Meta
          </span>
          {daily > 0 ? (
            <span className="flex items-center gap-1.5">
              <span className="border-fg-subtle/70 w-3 border-t border-dashed" />
              Budget a day
            </span>
          ) : null}
        </span>
        <span>{shortDay(last)}</span>
      </figcaption>
    </figure>
  );
}
