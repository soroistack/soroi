import { escapePath } from "~/features/browse/browse";

interface RepoRef {
  namespace: string;
  name: string;
}

export function repoBase(repo: RepoRef) {
  return `/${repo.namespace}/${repo.name}`;
}

function withPath(base: string, ref: string, path: string) {
  return `${base}/${escapePath(ref)}${path ? `/${escapePath(path)}` : ""}`;
}

export const treeUrl = (repo: RepoRef, ref: string, path = "") =>
  withPath(`${repoBase(repo)}/tree`, ref, path);
export const blobUrl = (repo: RepoRef, ref: string, path: string) =>
  withPath(`${repoBase(repo)}/blob`, ref, path);
export const blameUrl = (repo: RepoRef, ref: string, path: string) =>
  withPath(`${repoBase(repo)}/blame`, ref, path);
export const rawUrl = (repo: RepoRef, ref: string, path: string) =>
  withPath(`${repoBase(repo)}/raw`, ref, path);
export const commitsUrl = (repo: RepoRef, ref: string, path = "") =>
  withPath(`${repoBase(repo)}/commits`, ref, path);
export const commitUrl = (repo: RepoRef, sha: string) =>
  `${repoBase(repo)}/commit/${sha}`;

export const shortSha = (sha: string) => sha.slice(0, 7);

export const compareUrl = (
  repo: RepoRef,
  base = "",
  head = "",
  mode: "..." | ".." = "...",
) =>
  `${repoBase(repo)}/compare${head ? `/${escapePath(base)}${mode}${escapePath(head)}` : ""}`;
