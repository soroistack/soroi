import { buttonVariants, cn } from "@soroi/ui";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, formatRange, mondayOf } from "~/features/clock/zone";

// Week links keep the page and change only the "week" search value.
export function WeekNav({ monday, today }: { monday: string; today: string }) {
  const thisWeek = mondayOf(today);
  const link = (week: string) => ({
    to: "." as const,
    search: (prev: Record<string, unknown>) => ({
      ...prev,
      week: week === thisWeek ? undefined : week,
    }),
  });
  return (
    <div className="flex items-center gap-1">
      <Link
        {...link(addDays(monday, -7))}
        aria-label="Previous week"
        className={buttonVariants({ variant: "ghost", size: "icon" })}
      >
        <ChevronLeft />
      </Link>
      <span className="min-w-40 text-center text-sm font-medium tabular-nums">
        {monday === thisWeek
          ? "This week"
          : formatRange(monday, addDays(monday, 6))}
      </span>
      <Link
        {...link(addDays(monday, 7))}
        aria-label="Next week"
        className={buttonVariants({ variant: "ghost", size: "icon" })}
      >
        <ChevronRight />
      </Link>
      {monday !== thisWeek ? (
        <Link
          {...link(thisWeek)}
          className={cn(buttonVariants({ variant: "secondary", size: "sm" }))}
        >
          Today
        </Link>
      ) : null}
    </div>
  );
}
