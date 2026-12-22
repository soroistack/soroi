import { changeDate, changeDays } from "~/features/landing/changes";

const SHOWN = 4;

export function TrailChanges() {
  return (
    <ol className="flex flex-col gap-7">
      {changeDays.slice(0, SHOWN).map((day) => (
        <li key={day.date} className="grid gap-1 sm:grid-cols-4 sm:gap-6">
          <time
            dateTime={day.date}
            className="text-accent leading-8 font-semibold"
          >
            {changeDate(day.date)}
          </time>
          <ul className="flex flex-col gap-1 text-lg leading-8 sm:col-span-3">
            {day.changes.map((change) => (
              <li key={change.text}>{change.text}</li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
