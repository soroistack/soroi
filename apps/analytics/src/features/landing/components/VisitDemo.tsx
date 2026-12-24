import { useState, useSyncExternalStore } from "react";
import { ownVisit } from "~/features/landing/own-visit";

const days = ["Today", "Tomorrow"] as const;
const subscribe = () => () => undefined;

// The row that a visit to this page leaves in the database, made from the reader's own browser.
export function VisitDemo() {
  const visit = useSyncExternalStore(subscribe, ownVisit, () => null);
  const [day, setDay] = useState(0);
  const kept = [
    ["Page", visit?.page],
    ["Source", visit?.source],
    ["Device", visit?.device],
    ["Browser", visit?.browser],
    ["Country", "two letters, like EE"],
  ];
  return (
    <div className="flex flex-col gap-3">
      <dl className="bg-raised/60 rounded-panel flex flex-col gap-1 p-4 sm:p-6">
        {kept.map(([name, value]) => (
          <div key={name} className="flex h-9 items-center gap-4">
            <dt className="text-fg-muted w-24 shrink-0 text-sm sm:w-32">
              {name}
            </dt>
            <dd className="min-w-0 truncate font-mono text-sm">{value}</dd>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 sm:h-12">
          <dt className="text-fg-muted w-24 shrink-0 text-sm sm:w-32">
            Visitor
          </dt>
          <dd
            key={day}
            aria-live="polite"
            className="animate-rise-in text-accent min-w-0 truncate font-mono text-sm font-semibold"
          >
            {visit?.ids[day]}
          </dd>
          <dd className="flex gap-2 max-sm:w-full sm:ml-auto">
            {days.map((name, i) => (
              <button
                key={name}
                type="button"
                aria-pressed={i === day}
                onClick={() => setDay(i)}
                className="analytics-choice rounded-control h-10 cursor-pointer px-3.5 text-sm font-medium"
              >
                {name}
              </button>
            ))}
          </dd>
        </div>
      </dl>
      <p className="text-fg-muted px-4 text-sm leading-6 sm:px-6">
        There is no cookie. Your IP address and the full name of your browser
        are not kept.
      </p>
    </div>
  );
}
