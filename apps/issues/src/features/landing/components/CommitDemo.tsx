import { useState } from "react";
import { commitTitle, issueRefsIn } from "~/features/git/git";
import { StateIcon } from "~/features/issues/components/StateIcon";
import {
  demoLookup,
  demoOverview,
  heroCards,
  sunday,
} from "~/features/landing/demo-workspace";

const cards = [sunday, ...heroCards];
const teamKeys = demoOverview.teams.map((t) => t.key);

// The visitor writes a commit message. The issues it names collect the commit, like in the app.
export function CommitDemo() {
  const [message, setMessage] = useState(
    "fix: count the last night of a stay (WEB-24)",
  );
  const refs = issueRefsIn(message, teamKeys);
  const { type, summary } = commitTitle(message);
  return (
    <div className="bg-raised/60 rounded-panel flex min-h-64 flex-col gap-4 p-4 sm:p-6">
      <label className="flex flex-col gap-2">
        <span className="text-fg-muted font-mono text-sm">git commit -m</span>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value.replaceAll("\n", ""))}
          rows={2}
          spellCheck={false}
          className="bg-surface rounded-control focus-visible:shadow-focus w-full resize-none px-4 py-3 font-mono text-sm leading-6 outline-none sm:h-12"
        />
      </label>
      <ul aria-live="polite" className="flex flex-col gap-3">
        {refs.slice(0, 2).map((ref) => {
          const card = cards.find((c) => c.identifier === ref);
          const state = demoLookup.state.get(card?.stateId ?? "");
          if (!card || !state)
            return (
              <li key={ref} className="text-fg-muted px-2">
                There is no {ref} here. Try YARD-7.
              </li>
            );
          return (
            <li
              key={ref}
              className="bg-surface rounded-control animate-rise-in flex flex-col gap-3 px-4 py-3.5"
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <StateIcon kind={state.kind} tone={state.tone} />
                <span className="text-fg-subtle shrink-0 font-mono text-xs">
                  {card.identifier}
                </span>
                <span className="truncate font-medium">{card.title}</span>
              </span>
              <span className="flex min-w-0 items-center gap-2 text-sm">
                <span className="rounded-chip bg-raised px-1.5 py-0.5 font-mono text-xs">
                  main
                </span>
                {type ? (
                  <span className="text-fg-subtle font-mono text-xs">
                    {type}
                  </span>
                ) : null}
                <span className="text-fg-muted truncate">{summary}</span>
              </span>
            </li>
          );
        })}
        {refs.length === 0 ? (
          <li className="text-fg-muted px-2">
            No issue id in it, so it goes to no issue. Add WEB-24 or YARD-7.
          </li>
        ) : null}
      </ul>
    </div>
  );
}
