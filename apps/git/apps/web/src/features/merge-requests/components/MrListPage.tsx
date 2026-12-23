import type { MrFilter } from "~/features/merge-requests/merge-requests";
import { useState } from "react";
import { ListFilter, matchesText } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useRepoHeader } from "~/features/browse/use-repo-header";
import { mrNoun } from "~/features/linked/linked";
import { MrRow } from "~/features/merge-requests/components/MrRow";
import { mrsUrl, newMrUrl } from "~/features/merge-requests/urls";
import { useTRPC } from "~/platform/trpc-client";
import { buttonClasses } from "~/ui/button-classes";
import { EmptyState } from "~/ui/EmptyState";
import { Link } from "~/ui/Link";
import { panel } from "~/ui/panel";

const filters = [
  { state: "open", label: "Open" },
  { state: "merged", label: "Merged" },
  { state: "closed", label: "Closed" },
  { state: "all", label: "All" },
] as const;

export function MrListPage({
  ns,
  name,
  state,
}: {
  ns: string;
  name: string;
  state: MrFilter;
}) {
  const repo = useRepoHeader(ns, name);
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.mergeRequests.list.queryOptions({ ns, name, state }),
  );
  const canCreate =
    repo.role !== "read" && !repo.isMirror && repo.branches.length > 1;
  const noun = mrNoun(repo.linked?.provider ?? null);
  const [query, setQuery] = useState("");
  const shown = data.mergeRequests.filter((m) =>
    matchesText(
      query,
      m.title,
      `!${m.number}`,
      m.sourceBranch,
      m.targetBranch,
      m.author,
    ),
  );
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="rounded-control border-line bg-raised/40 flex gap-0.5 border p-0.5">
          {filters.map((f) => (
            <Link
              key={f.state}
              href={mrsUrl(repo, f.state)}
              aria-current={state === f.state ? "page" : undefined}
              className={`rounded-chip flex h-8 items-center gap-1.5 px-2.5 text-sm transition-colors sm:px-3 ${state === f.state ? "bg-surface text-fg font-medium shadow-sm" : "text-fg-muted hover:text-fg"}`}
            >
              {f.label}
              {f.state !== "all" && (
                <span className="text-2xs text-fg-subtle font-mono">
                  {data.counts[f.state]}
                </span>
              )}
            </Link>
          ))}
        </div>
        {data.mergeRequests.length > 0 && (
          <ListFilter
            value={query}
            onChange={setQuery}
            placeholder={`Filter ${noun}s`}
          />
        )}
        {canCreate && (
          <Link
            href={newMrUrl(repo)}
            className={`${buttonClasses("primary", "sm")} ml-auto`}
          >
            New {noun}
          </Link>
        )}
      </div>
      {data.mergeRequests.length === 0 ? (
        <EmptyState
          title={state === "open" ? `No open ${noun}s` : `No ${noun}s here`}
          icon="merge"
        >
          {state === "open" &&
            canCreate &&
            `Push a branch, then open a ${noun} to review it before it lands.`}
        </EmptyState>
      ) : (
        <ul className={`${panel} divide-line divide-y overflow-hidden`}>
          {shown.length === 0 && (
            <li className="text-fg-subtle px-4 py-6 text-center text-sm">
              No {noun} matches the filter.
            </li>
          )}
          {shown.map((m) => (
            <MrRow
              key={m.number}
              repo={repo}
              mr={m}
              status={data.statuses[m.headSha]}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
