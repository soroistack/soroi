import type { Ref, RepoContext } from "../app/types";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { Link } from "../ui/Link";
import { RelativeTime } from "../ui/RelativeTime";
import { newMrUrl, treeUrl } from "./urls";

export function RefsPage({ repo, refs, kind }: { repo: RepoContext; refs: Ref[]; kind: "branches" | "tags" }) {
  if (refs.length === 0) return <EmptyState title={kind === "tags" ? "No tags yet" : "No branches yet"} />;
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-panel">
      {refs.map((r) => (
        <li key={r.name} className="flex items-center">
          <Link navRow href={treeUrl(repo, r.name)} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-2.5 outline-none hover:bg-hover focus:bg-hover">
            <Icon name={kind === "tags" ? "tag" : "branch"} className="size-4 text-faint" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm">
                <span className="truncate font-mono font-medium">{r.name}</span>
                {r.isDefault && <span className="rounded border border-accent px-1.5 text-xs leading-5 text-accent">Default</span>}
              </p>
              <p className="mt-0.5 truncate text-xs text-muted">{r.subject}</p>
            </div>
            <span className="shrink-0 text-xs text-faint">
              <RelativeTime unix={r.date} />
            </span>
          </Link>
          {kind === "branches" && !r.isDefault && repo.role !== "read" && !repo.mirrorUrl && (
            <Link href={newMrUrl(repo, r.name, repo.defaultBranch)} className="shrink-0 px-4 text-xs text-accent hover:underline">
              Merge request
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
