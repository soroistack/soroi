import type { PageOf } from "../app/types";
import { buttonClasses } from "../ui/buttonClasses";
import { EmptyState } from "../ui/EmptyState";
import { Link } from "../ui/Link";
import { panel } from "../ui/panel";
import { mrsUrl, newMrUrl } from "../browse/urls";
import { MRRow } from "./MRRow";

const filters = [
  { state: "open", label: "Open" },
  { state: "merged", label: "Merged" },
  { state: "closed", label: "Closed" },
  { state: "all", label: "All" },
] as const;

export function MRListPage({ page }: { page: PageOf<"mergeRequests"> }) {
  const { repo } = page;
  const { state, mergeRequests, counts, statuses } = page.data;
  const canCreate = repo.role !== "read" && !repo.mirrorUrl && repo.branches.length > 1;
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex gap-0.5 rounded-control border border-line bg-raised/40 p-0.5">
          {filters.map((f) => (
            <Link
              key={f.state}
              href={mrsUrl(repo, f.state)}
              aria-current={state === f.state ? "page" : undefined}
              className={`flex h-8 items-center gap-1.5 rounded-chip px-2.5 text-sm transition-colors sm:px-3 ${state === f.state ? "bg-surface font-medium text-fg shadow-sm" : "text-fg-muted hover:text-fg"}`}
            >
              {f.label}
              {f.state !== "all" && <span className="font-mono text-2xs text-fg-subtle">{counts[f.state]}</span>}
            </Link>
          ))}
        </div>
        {canCreate && (
          <Link href={newMrUrl(repo)} className={`${buttonClasses("primary", "sm")} ml-auto`}>
            New merge request
          </Link>
        )}
      </div>
      {mergeRequests.length === 0 ? (
        <EmptyState title={state === "open" ? "No open merge requests" : "No merge requests here"} icon="merge">
          {state === "open" && canCreate && "Push a branch, then open a merge request to review it before it lands."}
        </EmptyState>
      ) : (
        <ul className={`${panel} divide-y divide-line overflow-hidden`}>
          {mergeRequests.map((m) => (
            <MRRow key={m.number} repo={repo} mr={m} status={statuses[m.headSha]} />
          ))}
        </ul>
      )}
    </div>
  );
}
