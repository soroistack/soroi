import type { DayWork } from "~/features/landing/day-line";
import { along, DAY } from "~/features/landing/day-line";
import { projectColor } from "~/features/projects/project-colors";

const hours = Array.from(
  { length: DAY.to - DAY.from },
  (_, index) => DAY.from + index,
);

// One day from morning to evening. Work fills it.
export function DayLine({ work }: { work: DayWork[] }) {
  return (
    <div aria-hidden className="day-line">
      <div className="day-track">
        {work.map((item) => (
          <span
            key={item.from}
            className="day-work"
            style={{
              left: along(item.from),
              width: `calc(${along(item.to)} - ${along(item.from)})`,
              background: projectColor(item.color),
            }}
          />
        ))}
      </div>
      <div className="day-hours text-fg-subtle text-2xs font-mono">
        {hours.map((hour) => (
          <span key={hour}>{String(hour).padStart(2, "0")}:00</span>
        ))}
      </div>
    </div>
  );
}
