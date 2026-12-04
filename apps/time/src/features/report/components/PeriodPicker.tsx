import { buttonVariants, cn, inputClasses } from "@soroi/ui";
import { Link, useNavigate } from "@tanstack/react-router";
import { lastMonth, thisMonth } from "~/features/report/report-search";

// Two dates plus quick links. The period lives in the URL, so it can be shared.
export function PeriodPicker({
  from,
  to,
  today,
}: {
  from: string;
  to: string;
  today: string;
}) {
  const navigate = useNavigate();
  const go = (period: { from: string; to: string }) =>
    navigate({
      to: ".",
      search: (prev: Record<string, unknown>) => ({ ...prev, ...period }),
    });
  const quick = [
    { label: "Last month", ...lastMonth(today) },
    { label: "This month", ...thisMonth(today) },
  ];
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="date"
        value={from}
        max={to}
        aria-label="From"
        onChange={(event) =>
          event.target.value && go({ from: event.target.value, to })
        }
        className={cn(inputClasses, "h-10 w-40")}
      />
      <span className="text-fg-subtle text-sm">to</span>
      <input
        type="date"
        value={to}
        min={from}
        aria-label="To"
        onChange={(event) =>
          event.target.value && go({ from, to: event.target.value })
        }
        className={cn(inputClasses, "h-10 w-40")}
      />
      {quick.map((item) => (
        <Link
          key={item.label}
          to="."
          search={(prev: Record<string, unknown>) => ({
            ...prev,
            from: item.from,
            to: item.to,
          })}
          className={cn(
            buttonVariants({
              variant:
                item.from === from && item.to === to ? "secondary" : "ghost",
              size: "sm",
            }),
          )}
        >
          {item.label}
        </Link>
      ))}
    </div>
  );
}
