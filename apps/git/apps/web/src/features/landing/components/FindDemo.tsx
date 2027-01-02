import { useState } from "react";
import { Highlight } from "~/features/palette/components/Highlight";
import { fuzzyFilter } from "~/features/palette/fuzzy";
import { Icon } from "~/ui/Icon";
import { noAutofill } from "~/ui/no-autofill";
import { panel } from "~/ui/panel";

const THINGS = [
  { text: "src/hours.ts", kind: "File" },
  { text: "src/doors/send-code.ts", kind: "File" },
  { text: "README.md", kind: "File" },
  { text: "sunday: { from: 12, to: 22 }", kind: "Line 10 of hours.ts" },
  { text: "export function sendCode(", kind: "Line 4 of send-code.ts" },
  { text: "sunday-hours", kind: "Branch" },
  { text: "main", kind: "Branch" },
  { text: "Open on Sundays", kind: "Merge request !12" },
  { text: "Show the sauna by the lake", kind: "Merge request !11" },
  { text: "vosu/booking", kind: "Repository" },
  { text: "vosu/website", kind: "Repository" },
  { text: "Access tokens", kind: "Setting" },
];

const SHOWN = 6;

export function FindDemo() {
  const [query, setQuery] = useState("sun");
  const found = fuzzyFilter(THINGS, query, (thing) => thing.text, SHOWN);
  return (
    <div className={`${panel} shadow-menu overflow-hidden`}>
      <label className="bg-raised/40 flex items-center gap-3 px-4">
        <Icon name="search" className="text-accent size-4 shrink-0" />
        <input
          {...noAutofill}
          value={query}
          maxLength={60}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Find anything in Soroi Git"
          placeholder="Type a name or a piece of code"
          className="h-14 w-full min-w-0 bg-transparent text-lg outline-none focus-visible:outline-none"
        />
      </label>
      <ul aria-live="polite" className="git-found flex flex-col p-2">
        {found.map((thing, index) => (
          <li
            key={thing.text}
            className={`rounded-control flex min-h-11 flex-wrap items-center justify-between gap-x-4 px-3 py-1 ${index === 0 ? "bg-raised" : ""}`}
          >
            <span className="min-w-0 truncate font-mono text-sm">
              <Highlight text={thing.text} query={query} />
            </span>
            <span className="text-fg-muted text-sm">{thing.kind}</span>
          </li>
        ))}
        {found.length === 0 && (
          <li className="text-fg-muted m-auto">Nothing has that name here.</li>
        )}
      </ul>
    </div>
  );
}
