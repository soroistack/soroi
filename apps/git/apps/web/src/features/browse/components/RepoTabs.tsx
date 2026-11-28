import type { RepoHeader } from "~/features/browse/browse";
import type { Tab } from "~/ui/TabBar";
import { commitsUrl, repoBase, treeUrl } from "~/features/browse/urls";
import { mrsUrl } from "~/features/merge-requests/urls";
import { pipelinesUrl } from "~/features/pipelines/urls";
import { TabBar } from "~/ui/TabBar";

export type RepoSection =
  | "files"
  | "commits"
  | "merge_requests"
  | "pipelines"
  | "branches"
  | "tags"
  | "settings";

export function RepoTabs({
  repo,
  section,
  refName,
}: {
  repo: RepoHeader;
  section: RepoSection;
  refName: string;
}) {
  const base = repoBase(repo);
  const ref = refName || repo.defaultBranch;
  const tabs: Tab[] = repo.empty
    ? [{ label: "Files", href: base, active: section === "files" }]
    : [
        {
          label: "Files",
          href: ref === repo.defaultBranch ? base : treeUrl(repo, ref),
          active: section === "files",
        },
        {
          label: "Commits",
          href: commitsUrl(repo, ref),
          active: section === "commits",
        },
        {
          label:
            repo.linked?.provider === "github"
              ? "Pull requests"
              : "Merge requests",
          count: repo.openMrs,
          href: mrsUrl(repo),
          active: section === "merge_requests",
        },
        {
          label: "Pipelines",
          href: pipelinesUrl(repo),
          active: section === "pipelines",
        },
        {
          label: "Branches",
          count: repo.branches.length,
          href: `${base}/branches`,
          active: section === "branches",
        },
        {
          label: "Tags",
          count: repo.tags.length,
          href: `${base}/tags`,
          active: section === "tags",
        },
      ];
  if (repo.role === "admin")
    tabs.push({
      label: "Settings",
      href: `${base}/settings`,
      active: section === "settings",
    });
  return <TabBar tabs={tabs} className="mt-6" />;
}
