import type { Page, RepoContext } from "../app/types";
import { Link } from "../ui/Link";
import { commitsUrl, mrsUrl, repoBase, treeUrl } from "./urls";

export function RepoTabs({ repo, kind }: { repo: RepoContext; kind: Page["kind"] }) {
  const base = repoBase(repo);
  const tabs = repo.empty
    ? [{ label: "Files", href: base, active: kind === "emptyRepo" }]
    : [
        { label: "Files", href: repo.ref === repo.defaultBranch ? base : treeUrl(repo, repo.ref), active: ["tree", "blob", "blame"].includes(kind) },
        { label: "Commits", href: commitsUrl(repo, repo.ref), active: kind === "commits" || kind === "commit" },
        {
          label: `Merge requests ${repo.openMrs}`,
          href: mrsUrl(repo),
          active: kind === "mergeRequests" || kind === "mergeRequest" || kind === "newMergeRequest",
        },
        { label: `Branches ${repo.branches.length}`, href: `${base}/branches`, active: kind === "branches" },
        { label: `Tags ${repo.tags.length}`, href: `${base}/tags`, active: kind === "tags" },
      ];
  if (repo.role === "admin") tabs.push({ label: "Settings", href: `${base}/settings`, active: kind === "repoSettings" });

  return (
    <nav className="mt-4 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <Link
          key={t.label}
          href={t.href}
          className={`-mb-px flex h-9 shrink-0 items-center border-b-2 px-3 text-sm ${t.active ? "border-accent font-medium text-fg" : "border-transparent text-muted hover:text-fg"}`}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
