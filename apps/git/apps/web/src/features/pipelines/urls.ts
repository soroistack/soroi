import { repoBase } from "~/features/browse/urls";

interface RepoRef {
  namespace: string;
  name: string;
}

export const pipelinesUrl = (repo: RepoRef) => `${repoBase(repo)}/pipelines`;
export const pipelineUrl = (repo: RepoRef, id: number) =>
  `${repoBase(repo)}/pipelines/${id}`;
export const jobUrl = (repo: RepoRef, id: number) =>
  `${repoBase(repo)}/jobs/${id}`;
export const jobLogUrl = (repo: RepoRef, id: number, offset: number) =>
  `/api/v1/repos/${repo.namespace}/${repo.name}/jobs/${id}/log?offset=${offset}`;
