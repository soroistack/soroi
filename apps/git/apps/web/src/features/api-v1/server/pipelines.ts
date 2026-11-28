import type { Viewer } from "~/features/accounts/accounts";
import type { Pipeline } from "~/features/pipelines/server/service";
import type { Repo } from "~/features/repos/server/service";
import {
  apiError,
  json,
  jsonBody,
  notFound,
  stringField,
} from "~/features/api-v1/server/http";
import { readLog } from "~/features/pipelines/server/runners";
import {
  cancelPipeline,
  getJob,
  getPipeline,
  listPipelines,
  pipelineUrl,
  retryPipeline,
  runForBranch,
} from "~/features/pipelines/server/service";
import { roleAtLeast } from "~/features/repos/repos";
import { defaultBranch, findRepo } from "~/features/repos/server/service";

function pipelineJson(repo: Repo, p: Pipeline) {
  const { repoId: _repoId, jobs, ...rest } = p;
  return {
    ...rest,
    webUrl: pipelineUrl(repo, p.id),
    jobs: jobs.map(({ stageIndex: _stageIndex, ...j }) => j),
  };
}

async function writable(viewer: Viewer, ns: string, name: string) {
  const found = await findRepo(viewer, ns, name);
  if (!found) return { ok: false as const, response: notFound() };
  if (!roleAtLeast(found.role, "write"))
    return {
      ok: false as const,
      response: apiError(403, "You do not have access"),
    };
  return { ok: true as const, repo: found.repo };
}

const idOf = (raw: string) => (/^\d+$/.test(raw) ? Number(raw) : NaN);

export async function getPipelines(
  request: Request,
  viewer: Viewer | null,
  ns: string,
  name: string,
) {
  const found = await findRepo(viewer, ns, name);
  if (!found) return notFound();
  const ref = new URL(request.url).searchParams.get("ref") ?? "";
  const list = await listPipelines(found.repo.id, ref);
  return json(
    200,
    list.map((p) => pipelineJson(found.repo, p)),
  );
}

export async function postPipeline(
  request: Request,
  viewer: Viewer,
  ns: string,
  name: string,
) {
  const found = await writable(viewer, ns, name);
  if (!found.ok) return found.response;
  const body = await jsonBody(request);
  if (!body) return apiError(400, "Expected a JSON body");
  const asked = stringField(body, "ref") ?? "";
  const ref = asked === "" ? await defaultBranch(found.repo.dir) : asked;
  const res = await runForBranch(
    found.repo,
    viewer.id,
    ref.replace(/^refs\/heads\//, ""),
  );
  if (!res.ok) return apiError(res.status, res.message);
  return json(200, pipelineJson(found.repo, res.pipeline));
}

export async function getOnePipeline(
  viewer: Viewer | null,
  ns: string,
  name: string,
  id: string,
) {
  const found = await findRepo(viewer, ns, name);
  if (!found) return notFound();
  const p = await getPipeline(found.repo.id, idOf(id));
  return p ? json(200, pipelineJson(found.repo, p)) : notFound();
}

export async function cancelOnePipeline(
  viewer: Viewer,
  ns: string,
  name: string,
  id: string,
) {
  const found = await writable(viewer, ns, name);
  if (!found.ok) return found.response;
  const res = await cancelPipeline(found.repo, idOf(id));
  if (!res.ok) return apiError(res.status, res.message);
  const p = await getPipeline(found.repo.id, idOf(id));
  return p ? json(200, pipelineJson(found.repo, p)) : notFound();
}

export async function retryOnePipeline(
  viewer: Viewer,
  ns: string,
  name: string,
  id: string,
) {
  const found = await writable(viewer, ns, name);
  if (!found.ok) return found.response;
  const res = await retryPipeline(found.repo, viewer.id, idOf(id));
  if (!res.ok) return apiError(res.status, res.message);
  return json(200, pipelineJson(found.repo, res.pipeline));
}

// The log from ?offset=. X-Job-State lets a client follow the log until the job ends.
export async function jobLog(
  request: Request,
  viewer: Viewer | null,
  ns: string,
  name: string,
  id: string,
) {
  const found = await findRepo(viewer, ns, name);
  if (!found) return notFound();
  const job = await getJob(found.repo.id, idOf(id));
  if (!job) return notFound();
  const offset = Number(new URL(request.url).searchParams.get("offset") ?? 0);
  const data = await readLog(
    job.id,
    Number.isFinite(offset) ? Math.floor(offset) : 0,
  );
  return new Response(new Uint8Array(data), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "x-job-state": job.state,
      "cache-control": "no-store",
    },
  });
}
