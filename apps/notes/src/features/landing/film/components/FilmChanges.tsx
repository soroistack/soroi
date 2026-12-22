import { changeDate, changeDays } from "~/features/landing/changes";

const SHOWN = 4;

export function FilmChanges() {
  if (changeDays.length === 0) return null;
  return (
    <section
      id="changes"
      className="grid scroll-mt-16 gap-10 px-4 sm:px-8 lg:grid-cols-5 lg:gap-16"
    >
      <h2 className="film-heading font-display font-medium lg:col-span-2">
        What changed lately
      </h2>
      <ol className="flex flex-col gap-10 lg:col-span-3">
        {changeDays.slice(0, SHOWN).map((day) => (
          <li key={day.date} className="flex flex-col gap-2">
            <time
              dateTime={day.date}
              className="text-accent font-display text-lg font-medium tracking-tight"
            >
              {changeDate(day.date)}
            </time>
            <ul className="flex flex-col gap-1.5 text-xl leading-8">
              {day.changes.map((change) => (
                <li key={change.text}>{change.text}</li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}
