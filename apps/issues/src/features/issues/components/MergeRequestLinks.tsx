import type { MrState } from "~/features/git/git";
import { pickerTrigger } from "~/features/issues/components/picker-trigger";

const stateLooks: Record<MrState, { name: string; className: string }> = {
  open: { name: "Open", className: "text-tone-sky" },
  merged: { name: "Merged", className: "text-tone-violet" },
  closed: { name: "Closed", className: "text-fg-subtle" },
};

export function MergeRequestLinks({
  mergeRequests,
}: {
  mergeRequests: {
    id: string;
    url: string;
    repo: string;
    number: number;
    title: string;
    state: MrState;
  }[];
}) {
  return (
    <ul className="flex flex-col">
      {mergeRequests.map((mr) => (
        <li key={mr.id}>
          <a
            href={mr.url}
            target="_blank"
            rel="noreferrer"
            className={`${pickerTrigger.row} flex-col items-start gap-0.5 py-1.5`}
          >
            <span className="w-full truncate">{mr.title}</span>
            <span className="text-fg-subtle flex w-full items-center gap-1.5 text-xs">
              <span className={stateLooks[mr.state].className}>
                {stateLooks[mr.state].name}
              </span>
              <span className="truncate font-mono">
                {mr.repo.split("/").at(-1)} !{mr.number}
              </span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}
