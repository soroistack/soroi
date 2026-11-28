import { repoBase } from "~/features/browse/urls";

interface RepoRef {
  namespace: string;
  name: string;
}

export const mrsUrl = (repo: RepoRef, state?: string) =>
  `${repoBase(repo)}/merge_requests${state && state !== "open" ? `?state=${state}` : ""}`;

export const mrUrl = (
  repo: RepoRef,
  number: number,
  tab?: "changes" | "commits",
) => `${repoBase(repo)}/merge_requests/${number}${tab ? `/${tab}` : ""}`;

export function newMrUrl(repo: RepoRef, source?: string, target?: string) {
  const q = new URLSearchParams();
  if (source) q.set("source", source);
  if (target) q.set("target", target);
  const qs = q.toString();
  return `${repoBase(repo)}/merge_requests/new${qs ? `?${qs}` : ""}`;
}
