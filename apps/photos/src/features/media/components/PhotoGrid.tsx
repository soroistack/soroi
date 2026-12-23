import type { MonthGroup } from "~/features/media/grouping";
import type { Selection } from "~/features/media/use-selection";
import { DaySection } from "~/features/media/components/DaySection";
import { dayLabel, monthLabel } from "~/features/media/dates";
import { monthAnchor } from "~/features/media/grouping";

export function PhotoGrid({
  months,
  today,
  selection,
}: {
  months: MonthGroup[];
  today: string;
  selection: Selection | null;
}) {
  return (
    <div className="flex flex-col gap-8">
      {months.map((month) => (
        <section
          key={month.month}
          id={monthAnchor(month.month)}
          className="photo-month flex scroll-mt-4 flex-col gap-4"
        >
          <h2 className="font-display text-lg font-medium tracking-tight">
            {monthLabel(month.month)}
          </h2>
          <div className="flex flex-wrap gap-x-5 gap-y-6">
            {month.days.map((day) => (
              <DaySection
                key={day.day}
                label={dayLabel(day.day, today)}
                place={day.place}
                items={day.items}
                selection={selection}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
