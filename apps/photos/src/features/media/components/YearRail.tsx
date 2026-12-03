import type { MonthGroup } from "~/features/media/grouping";
import { monthAnchor } from "~/features/media/grouping";

// Jumps to a year on a long timeline. The newest month of each year is its target.
export function YearRail({ months }: { months: MonthGroup[] }) {
  const years: { year: string; month: string; count: number }[] = [];
  for (const month of months) {
    const year = month.month.slice(0, 4);
    const count = month.days.reduce((sum, day) => sum + day.items.length, 0);
    const last = years.at(-1);
    if (last?.year === year) last.count += count;
    else years.push({ year, month: month.month, count });
  }
  if (years.length < 2) return null;
  return (
    <nav
      aria-label="Years"
      className="sticky top-6 hidden w-14 shrink-0 flex-col items-end gap-0.5 self-start lg:flex"
    >
      {years.map((entry) => (
        <button
          key={entry.year}
          type="button"
          title={`${entry.count} in ${entry.year}`}
          onClick={() =>
            document
              .getElementById(monthAnchor(entry.month))
              ?.scrollIntoView({ behavior: "smooth" })
          }
          className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg cursor-pointer px-2 py-1 font-mono text-xs tabular-nums transition-colors"
        >
          {entry.year}
        </button>
      ))}
    </nav>
  );
}
