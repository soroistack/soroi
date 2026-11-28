import type { RepoSection } from "~/features/browse/components/RepoTabs";

// Which tab a repo path belongs to: /ns/name/<section>/...
export function sectionOf(pathname: string): RepoSection {
  const section = pathname.split("/")[3] ?? "";
  if (
    section === "commits" ||
    section === "commit" ||
    section === "compare" ||
    section === "graph"
  )
    return "commits";
  if (section === "pipelines" || section === "jobs") return "pipelines";
  if (
    section === "merge_requests" ||
    section === "branches" ||
    section === "tags" ||
    section === "settings"
  )
    return section;
  return "files";
}

export function segmentsOf(splat: string | undefined) {
  return (splat ?? "").split("/").filter(Boolean);
}
