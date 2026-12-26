import { changeDays } from "../changelog";

const SHOWN = 4;

const dayFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

export function TrailChanges() {
  return (
    <ol className="flex flex-col gap-7">
      {changeDays.slice(0, SHOWN).map((day) => (
        <li key={day.date} className="grid gap-1 sm:grid-cols-4 sm:gap-6">
          <time dateTime={day.date} className="text-accent leading-8 font-semibold">
            {dayFormat.format(new Date(`${day.date}T00:00:00Z`))}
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
