type Day = { date: string; changes: { kind: "new" | "fix"; text: string }[] };

// The images workflow writes changelog.json into the app's folder before the build
// (packages/ui/scripts/changelog.ts). Without the file, the section stays hidden.
const files = import.meta.glob<Day[]>("/changelog.json", { eager: true, import: "default" });
const DAYS = Object.values(files)[0] ?? [];
const SHOWN = 4;

const formatDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

export function LandingChanges() {
  if (DAYS.length === 0) return null;
  const older = DAYS.slice(SHOWN);
  return (
    <section id="changes" className="grid scroll-mt-8 grid-cols-1 gap-8 lg:grid-cols-3 lg:gap-16">
      <div className="flex flex-col gap-3">
        <h2 className="font-display text-2xl font-medium tracking-tight">Changes</h2>
        <p className="text-fg-muted">What changed in the app lately, newest first.</p>
      </div>
      <div className="min-w-0 lg:col-span-2">
        <DayList days={DAYS.slice(0, SHOWN)} />
        {older.length > 0 && (
          <details className="group mt-4">
            <summary className="text-fg-muted hover:text-fg cursor-pointer list-none font-medium">
              <span className="group-open:hidden">Show {older.length} earlier days</span>
              <span className="hidden group-open:inline">Hide earlier days</span>
            </summary>
            <div className="mt-4">
              <DayList days={older} />
            </div>
          </details>
        )}
      </div>
    </section>
  );
}

function DayList({ days }: { days: Day[] }) {
  return (
    <ol className="divide-line border-line divide-y border-y">
      {days.map((day) => (
        <li key={day.date} className="grid gap-2 py-4 sm:grid-cols-4 sm:gap-6">
          <time dateTime={day.date} className="font-medium">
            {formatDate(day.date)}
          </time>
          <ul className="text-fg-muted flex flex-col gap-1.5 sm:col-span-3">
            {day.changes.map((change) => (
              <li key={change.text} className="flex gap-3">
                <span className="w-8 shrink-0 pt-0.5 font-mono text-xs uppercase">
                  {change.kind === "fix" ? "Fix" : "New"}
                </span>
                <span>{change.text}</span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
