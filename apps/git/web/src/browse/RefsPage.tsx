import type { Ref, RepoContext } from "../app/types";
import { Badge } from "../ui/Badge";
import { buttonClasses } from "../ui/buttonClasses";
import { EmptyState } from "../ui/EmptyState";
import { Icon } from "../ui/Icon";
import { Link } from "../ui/Link";
import { panel } from "../ui/panel";
import { RelativeTime } from "../ui/RelativeTime";
import { compareUrl, newMrUrl, treeUrl } from "./urls";

export function RefsPage({ repo, refs, kind }: { repo: RepoContext; refs: Ref[]; kind: "branches" | "tags" }) {
  if (refs.length === 0) return <EmptyState title={kind === "tags" ? "No tags yet" : "No branches yet"} icon={kind === "tags" ? "tag" : "branch"} />;
  return (
    <ul className={`${panel} divide-y divide-line overflow-hidden`}>
      {refs.map((r) => (
        <li key={r.name} className="flex items-center">
          <Link
            navRow
            href={treeUrl(repo, r.name)}
            className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 outline-none transition-colors hover:bg-raised/50 focus:bg-raised/60 focus:shadow-row-focus sm:px-5"
          >
            <Icon name={kind === "tags" ? "tag" : "branch"} className="size-4 text-fg-subtle" />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-sm">
                <span className="truncate font-mono font-medium text-fg">{r.name}</span>
                {r.isDefault && <Badge tone="accent">Default</Badge>}
              </p>
              <p className="mt-0.5 truncate text-xs text-fg-muted">{r.subject}</p>
            </div>
            <span className="hidden shrink-0 text-xs text-fg-subtle sm:inline">
              <RelativeTime unix={r.date} />
            </span>
          </Link>
          {!r.isDefault && (
            <Link href={compareUrl(repo, repo.defaultBranch, r.name)} className={`${buttonClasses("ghost", "sm")} mr-1`}>
              Compare
            </Link>
          )}
          {kind === "branches" && !r.isDefault && repo.role !== "read" && !repo.mirrorUrl && (
            <Link href={newMrUrl(repo, r.name, repo.defaultBranch)} className={`${buttonClasses("ghost", "sm")} mr-2 sm:mr-3`}>
              Merge request
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}
