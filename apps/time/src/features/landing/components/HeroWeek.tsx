import type { HeroScene } from "~/features/landing/hero-script";
import { entryLength, formatHours } from "~/features/clock/duration";
import { weekDays } from "~/features/clock/zone";
import { DayGroup } from "~/features/entries/components/DayGroup";
import { WeekChart } from "~/features/entries/components/WeekChart";
import { friday, plantingPlan, ZONE } from "~/features/landing/demo-hours";

const TODAY = "2027-04-30";
const days = weekDays("2027-04-26");
const MINUTE = 60_000;
// Monday to Thursday.
const before = [410, 435, 330, 460].map((minutes) => minutes * MINUTE);
const nothing = () => undefined;

// Mari's week. The running entry grows in it while the clock runs.
export function HeroWeek({ scene }: { scene: HeroScene }) {
  const now = plantingPlan.startedAt.getTime() + (scene.ms ?? 0);
  const entries =
    scene.ms === null
      ? friday
      : [
          {
            ...plantingPlan,
            endedAt: scene.stopped ? plantingPlan.endedAt : null,
          },
          ...friday,
        ];
  const today = entries.reduce(
    (sum, entry) => sum + entryLength(entry, now),
    0,
  );
  const group = { day: TODAY, today: TODAY, timeZone: ZONE, onOpen: nothing };
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <div className="flex items-baseline gap-3">
        <span className="font-display text-lg font-medium tracking-tight">
          Week
        </span>
        <span className="text-fg-muted font-mono text-sm tabular-nums">
          {formatHours(before.reduce((sum, ms) => sum + ms, today))}
        </span>
      </div>
      <div className="relative">
        <WeekChart
          days={days}
          totals={[...before, today, 0, 0]}
          today={TODAY}
        />
        <span data-sheet="week" className="time-friday" />
      </div>
      <div className="time-stack time-rows">
        <div className="invisible">
          <DayGroup
            {...group}
            entries={[plantingPlan, ...friday]}
            totalMs={0}
            now={now}
            onContinue={nothing}
          />
        </div>
        <DayGroup
          {...group}
          entries={entries}
          totalMs={today}
          now={now}
          onContinue={nothing}
        />
        <span data-link="report" className="time-total" />
      </div>
    </div>
  );
}
