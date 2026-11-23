import type { PageOf } from "../app/types";
import { EmptyState } from "../ui/EmptyState";
import { Link } from "../ui/Link";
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
      <div className="mb-3 flex items-center gap-1">
        {filters.map((f) => (
          <Link
            key={f.state}
            href={mrsUrl(repo, f.state)}
            className={`flex h-7 items-center gap-1.5 rounded-md px-2.5 text-sm ${state === f.state ? "bg-hover font-medium text-fg" : "text-muted hover:text-fg"}`}
          >
            {f.label}
            {f.state !== "all" && <span className="text-xs text-faint">{counts[f.state]}</span>}
          </Link>
        ))}
        {canCreate && (
          <Link href={newMrUrl(repo)} className="ml-auto flex h-8 items-center rounded-md bg-accent px-3 text-sm font-medium text-accent-fg hover:brightness-110">
            New merge request
          </Link>
        )}
      </div>
      {mergeRequests.length === 0 ? (
        <EmptyState title={state === "open" ? "No open merge requests" : "No merge requests here"}>
          {state === "open" && canCreate && "Push a branch, then open a merge request to review it before it lands."}
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-panel">
          {mergeRequests.map((m) => (
            <MRRow key={m.number} repo={repo} mr={m} status={statuses[m.headSha]} />
          ))}
        </ul>
      )}
    </div>
  );
}
