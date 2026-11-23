import type { Repo } from "../app/types";

export function encodePath(p: string) {
  return p.split("/").map(encodeURIComponent).join("/");
}

export function repoBase(repo: Pick<Repo, "namespace" | "name">) {
  return `/${repo.namespace}/${repo.name}`;
}

function withPath(base: string, ref: string, path: string) {
  return `${base}/${encodePath(ref)}${path ? "/" + encodePath(path) : ""}`;
}

export const treeUrl = (repo: Repo, ref: string, path = "") => withPath(repoBase(repo) + "/tree", ref, path);
export const blobUrl = (repo: Repo, ref: string, path: string) => withPath(repoBase(repo) + "/blob", ref, path);
export const blameUrl = (repo: Repo, ref: string, path: string) => withPath(repoBase(repo) + "/blame", ref, path);
export const rawUrl = (repo: Repo, ref: string, path: string) => withPath(repoBase(repo) + "/raw", ref, path);
export const commitsUrl = (repo: Repo, ref: string, path = "") => withPath(repoBase(repo) + "/commits", ref, path);
export const commitUrl = (repo: Repo, sha: string) => `${repoBase(repo)}/commit/${sha}`;

export const shortSha = (sha: string) => sha.slice(0, 7);

export const mrsUrl = (repo: Repo, state?: string) => `${repoBase(repo)}/merge_requests${state && state !== "open" ? `?state=${state}` : ""}`;
export const mrUrl = (repo: Repo, n: number, tab?: "changes" | "commits") => `${repoBase(repo)}/merge_requests/${n}${tab ? "/" + tab : ""}`;
export const newMrUrl = (repo: Repo, source?: string, target?: string) => {
  const q = new URLSearchParams();
  if (source) q.set("source", source);
  if (target) q.set("target", target);
  const qs = q.toString();
  return `${repoBase(repo)}/merge_requests/new${qs ? "?" + qs : ""}`;
};
export const mrApi = (repo: Repo, n?: number) => `/api/repos/${repo.namespace}/${repo.name}/merge_requests${n ? "/" + n : ""}`;

export const pipelinesUrl = (repo: Repo) => `${repoBase(repo)}/pipelines`;
export const pipelineUrl = (repo: Repo, id: number) => `${repoBase(repo)}/pipelines/${id}`;
export const jobUrl = (repo: Repo, id: number) => `${repoBase(repo)}/jobs/${id}`;
export const v1Repo = (repo: Repo) => `/api/v1/repos/${repo.namespace}/${repo.name}`;
export const compareUrl = (repo: Repo, base = "", head = "", mode: "..." | ".." = "...") =>
  `${repoBase(repo)}/compare${head ? `/${encodePath(base)}${mode}${encodePath(head)}` : ""}`;
