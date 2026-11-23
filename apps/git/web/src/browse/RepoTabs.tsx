import type { Page, RepoContext } from "../app/types";
import { TabBar, type Tab } from "../ui/TabBar";
import { commitsUrl, mrsUrl, pipelinesUrl, repoBase, treeUrl } from "./urls";

export function RepoTabs({ repo, kind }: { repo: RepoContext; kind: Page["kind"] }) {
  const base = repoBase(repo);
  const tabs: Tab[] = repo.empty
    ? [{ label: "Files", href: base, active: kind === "emptyRepo" }]
    : [
        { label: "Files", href: repo.ref === repo.defaultBranch ? base : treeUrl(repo, repo.ref), active: ["tree", "blob", "blame"].includes(kind) },
        { label: "Commits", href: commitsUrl(repo, repo.ref), active: kind === "commits" || kind === "commit" || kind === "compare" || kind === "graph" },
        {
          label: "Merge requests",
          count: repo.openMrs,
          href: mrsUrl(repo),
          active: kind === "mergeRequests" || kind === "mergeRequest" || kind === "newMergeRequest",
        },
        { label: "Pipelines", href: pipelinesUrl(repo), active: kind === "pipelines" || kind === "pipeline" || kind === "job" },
        { label: "Branches", count: repo.branches.length, href: `${base}/branches`, active: kind === "branches" },
        { label: "Tags", count: repo.tags.length, href: `${base}/tags`, active: kind === "tags" },
      ];
  if (repo.role === "admin") tabs.push({ label: "Settings", href: `${base}/settings`, active: kind === "repoSettings" });

  return <TabBar tabs={tabs} className="mt-6" />;
}
