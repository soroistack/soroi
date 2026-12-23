import { readyApps } from "~/features/catalog/apps";
import { AppMark } from "~/ui/AppMark";

type Day = {
  date: string;
  changes: { apps: string[]; kind: "new" | "fix"; text: string }[];
};

// The images workflow writes changelog.json before the build (packages/ui/scripts/changelog.ts).
// Without the file, the section stays hidden. Only apps that are ready show.
const files = import.meta.glob<Day[]>("/changelog.json", {
  eager: true,
  import: "default",
});
const DAYS = (Object.values(files)[0] ?? [])
  .map((day) => ({
    date: day.date,
    changes: day.changes.flatMap((change) => {
      const apps = readyApps.filter((app) => change.apps.includes(app.id));
      return apps.length > 0 ? [{ ...change, apps }] : [];
    }),
  }))
  .filter((day) => day.changes.length > 0);

const formatDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

export function ChangesSection() {
  if (DAYS.length === 0) return null;
  return (
    <section
      id="changes"
      className="grid scroll-mt-24 grid-cols-1 gap-6 lg:grid-cols-3 lg:gap-16"
    >
      <div className="flex flex-col gap-3">
        <h2 className="font-display text-title font-medium tracking-tight">
          Latest changes
        </h2>
        <p className="text-fg-muted">
          What changed in all the apps lately, newest first. Scroll for more.
        </p>
      </div>
      <ol className="bg-surface rounded-panel max-h-96 min-w-0 overflow-y-auto overscroll-contain px-5 lg:col-span-2">
        {DAYS.map((day) => (
          <li key={day.date}>
            <time
              dateTime={day.date}
              className="bg-surface sticky top-0 block pt-4 pb-2 font-medium"
            >
              {formatDate(day.date)}
            </time>
            <ul className="flex flex-col gap-2.5 pb-4">
              {day.changes.map((change) => (
                <li
                  key={change.text}
                  className="grid gap-1 sm:grid-cols-[9rem_2.5rem_1fr] sm:gap-3"
                >
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1 self-start">
                    {change.apps.map((app) => (
                      <span key={app.id} className="flex items-center gap-1.5">
                        <AppMark app={app} className="size-4 rounded-sm" />
                        {app.name}
                      </span>
                    ))}
                  </span>
                  <span className="text-fg-subtle hidden pt-0.5 font-mono text-xs uppercase sm:block">
                    {change.kind === "fix" ? "Fix" : "New"}
                  </span>
                  <span className="text-fg-muted">{change.text}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}
