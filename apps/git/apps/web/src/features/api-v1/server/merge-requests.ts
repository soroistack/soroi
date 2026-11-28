import type { Viewer } from "~/features/accounts/accounts";
import type { LinkedMr } from "~/features/linked/server/merge-requests";
import type { MergeRequest } from "~/features/merge-requests/server/service";
import type { Repo } from "~/features/repos/server/service";
import {
  apiError,
  json,
  jsonBody,
  notFound,
  stringField,
} from "~/features/api-v1/server/http";
import { combinedFor } from "~/features/checks/server/service";
import {
  mergeRequestEvent,
  refsChanged,
} from "~/features/events/server/service";
import {
  linkedComment,
  linkedComments,
  linkedCreate,
  linkedGet,
  linkedList,
  linkedMerge,
  linkedUpdate,
} from "~/features/linked/server/merge-requests";
import { MR_STATES } from "~/features/merge-requests/merge-requests";
import {
  addComment,
  checkMerge,
  createMr,
  getMr,
  listComments,
  listMrs,
  mergeMr,
  updateMr,
} from "~/features/merge-requests/server/service";
import { webUrl } from "~/features/repos/server/clone-urls";
import { defaultBranch, findRepo } from "~/features/repos/server/service";

async function mrJson(repo: Repo, mr: MergeRequest, withMergeable: boolean) {
  const { id: _id, repoId: _repoId, authorId: _authorId, ...rest } = mr;
  return {
    ...rest,
    mergeSha: mr.mergeSha || undefined,
    mergedBy: mr.mergedBy || undefined,
    webUrl: webUrl(repo.namespace, repo.name, `/merge_requests/${mr.number}`),
    checkState: await combinedFor(repo.id, mr.headSha),
    mergeable:
      withMergeable && mr.state === "open"
        ? (await checkMerge(repo.dir, mr)).state
        : undefined,
  };
}

// A pull request of a linked repo has the same JSON as a merge request, plus external: where it lives.
async function linkedJson(
  repo: Repo,
  viewer: Viewer | null,
  mr: LinkedMr,
  full: boolean,
) {
  const { id: _id, repoId: _repoId, authorId: _authorId, ...rest } = mr;
  const base = {
    ...rest,
    mergeSha: mr.mergeSha || undefined,
    mergedBy: mr.mergedBy || undefined,
    webUrl: webUrl(repo.namespace, repo.name, `/merge_requests/${mr.number}`),
    checkState: await combinedFor(repo.id, mr.headSha),
  };
  if (!full) return base;
  const [got, comments] = await Promise.all([
    linkedGet(repo, viewer, mr.number),
    linkedComments(repo, viewer, mr.number),
  ]);
  return {
    ...base,
    mergeable:
      got.ok && got.pr.state === "open" ? got.pr.mergeable.state : undefined,
    comments: (comments.ok ? comments.comments : []).map((c) => ({
      author: c.author,
      body: c.body,
      path: c.path || undefined,
      side: c.side || undefined,
      line: c.line || undefined,
      commitSha: c.commitSha || undefined,
      createdAt: c.createdAt,
    })),
  };
}

async function fullMr(repo: Repo, mr: MergeRequest) {
  const comments = await listComments(mr.id);
  return {
    ...(await mrJson(repo, mr, true)),
    comments: comments.map(({ html: _html, ...c }) => ({
      ...c,
      path: c.path || undefined,
      side: c.side || undefined,
      line: c.line || undefined,
      commitSha: c.commitSha || undefined,
    })),
  };
}

async function linkedRepo(viewer: Viewer | null, ns: string, name: string) {
  const found = await findRepo(viewer, ns, name);
  return found?.repo.linkProvider ? found.repo : null;
}

const numberOf = (n: string) => (/^\d+$/.test(n) ? Number(n) : 0);

async function findMr(
  viewer: Viewer | null,
  ns: string,
  name: string,
  n: string,
) {
  const found = await findRepo(viewer, ns, name);
  if (!found) return null;
  const mr = /^\d+$/.test(n) ? await getMr(found.repo.id, Number(n)) : null;
  return mr ? { ...found, mr } : null;
}

export async function listMergeRequests(
  request: Request,
  viewer: Viewer | null,
  ns: string,
  name: string,
) {
  const found = await findRepo(viewer, ns, name);
  if (!found) return notFound();
  const asked = new URL(request.url).searchParams.get("state") ?? "";
  const state = asked === "" ? "open" : asked === "all" ? undefined : asked;
  if (state !== undefined && !(MR_STATES as readonly string[]).includes(state))
    return json(200, []);
  if (found.repo.linkProvider) {
    const res = await linkedList(
      found.repo,
      viewer,
      state as (typeof MR_STATES)[number] | undefined,
    );
    if (!res.ok) return apiError(res.status, res.message);
    return json(
      200,
      await Promise.all(
        res.mergeRequests.map((mr) =>
          linkedJson(found.repo, viewer, mr, false),
        ),
      ),
    );
  }
  const list = await listMrs(
    found.repo.id,
    state as (typeof MR_STATES)[number] | undefined,
  );
  return json(
    200,
    await Promise.all(list.map((mr) => mrJson(found.repo, mr, false))),
  );
}

export async function postMergeRequest(
  request: Request,
  viewer: Viewer,
  ns: string,
  name: string,
) {
  const found = await findRepo(viewer, ns, name);
  if (!found) return notFound();
  const body = await jsonBody(request);
  if (!body) return apiError(400, "Expected a JSON body");
  const asked = stringField(body, "targetBranch") ?? "";
  const target = asked === "" ? await defaultBranch(found.repo.dir) : asked;
  if (found.repo.linkProvider) {
    const linked = await linkedCreate(found.repo, found.role, viewer, {
      title: stringField(body, "title"),
      description: stringField(body, "description"),
      sourceBranch: stringField(body, "sourceBranch"),
      targetBranch: target,
    });
    if (!linked.ok) return apiError(linked.status, linked.message);
    return json(200, await linkedJson(found.repo, viewer, linked.mr, true));
  }
  const res = await createMr(found.repo, found.role, viewer, {
    title: stringField(body, "title"),
    description: stringField(body, "description"),
    sourceBranch: stringField(body, "sourceBranch"),
    targetBranch: target,
  });
  if (!res.ok) return apiError(res.status, res.message);
  await mergeRequestEvent(found.repo, viewer, res.mr, "opened");
  return json(200, await mrJson(found.repo, res.mr, true));
}

export async function getMergeRequest(
  viewer: Viewer | null,
  ns: string,
  name: string,
  n: string,
) {
  const repo = await linkedRepo(viewer, ns, name);
  if (repo) {
    const got = await linkedGet(repo, viewer, numberOf(n));
    if (!got.ok) return apiError(got.status, got.message);
    return json(200, await linkedJson(repo, viewer, got.mr, true));
  }
  const found = await findMr(viewer, ns, name, n);
  return found ? json(200, await fullMr(found.repo, found.mr)) : notFound();
}

export async function patchMergeRequest(
  request: Request,
  viewer: Viewer,
  ns: string,
  name: string,
  n: string,
) {
  const linked = await findRepo(viewer, ns, name);
  if (linked?.repo.linkProvider) {
    const body = await jsonBody(request);
    if (!body) return apiError(400, "Expected a JSON body");
    const res = await linkedUpdate(
      linked.repo,
      linked.role,
      viewer,
      numberOf(n),
      {
        title: stringField(body, "title"),
        description: stringField(body, "description"),
        state: stringField(body, "state"),
      },
    );
    if (!res.ok) return apiError(res.status, res.message);
    return json(200, await linkedJson(linked.repo, viewer, res.mr, true));
  }
  const found = await findMr(viewer, ns, name, n);
  if (!found) return notFound();
  const body = await jsonBody(request);
  if (!body) return apiError(400, "Expected a JSON body");
  const res = await updateMr(found.repo, found.role, viewer, found.mr, {
    title: stringField(body, "title"),
    description: stringField(body, "description"),
    state: stringField(body, "state"),
  });
  if (!res.ok) return apiError(res.status, res.message);
  const fresh = await getMr(found.repo.id, found.mr.number);
  if (!fresh) return notFound();
  if (res.action)
    await mergeRequestEvent(found.repo, viewer, fresh, res.action);
  return json(200, await fullMr(found.repo, fresh));
}

export async function mergeMergeRequest(
  request: Request,
  viewer: Viewer,
  ns: string,
  name: string,
  n: string,
) {
  const linked = await findRepo(viewer, ns, name);
  if (linked?.repo.linkProvider) {
    const body = await jsonBody(request);
    if (!body) return apiError(400, "Expected a JSON body");
    const res = await linkedMerge(
      linked.repo,
      linked.role,
      viewer,
      numberOf(n),
      {
        deleteSource: body.deleteSource === true,
        squash: body.squash === true,
      },
    );
    if (!res.ok) return apiError(res.status, res.message);
    return json(200, await linkedJson(linked.repo, viewer, res.mr, true));
  }
  const found = await findMr(viewer, ns, name, n);
  if (!found) return notFound();
  const body = await jsonBody(request);
  if (!body) return apiError(400, "Expected a JSON body");
  const res = await mergeMr(found.repo, found.role, viewer, found.mr, {
    deleteSource: body.deleteSource === true,
    squash: body.squash === true,
  });
  if (!res.ok) return apiError(res.status, res.message);
  // The merge changed branches like a push does, so other merge requests and push webhooks follow.
  await refsChanged(found.repo, viewer, res.changes);
  const fresh = await getMr(found.repo.id, found.mr.number);
  if (!fresh) return notFound();
  await mergeRequestEvent(found.repo, viewer, fresh, "merged");
  return json(200, await fullMr(found.repo, fresh));
}

export async function commentMergeRequest(
  request: Request,
  viewer: Viewer,
  ns: string,
  name: string,
  n: string,
) {
  const linked = await findRepo(viewer, ns, name);
  if (linked?.repo.linkProvider) {
    const body = await jsonBody(request);
    if (!body) return apiError(400, "Expected a JSON body");
    const res = await linkedComment(
      linked.repo,
      linked.role,
      viewer,
      numberOf(n),
      {
        body: stringField(body, "body"),
        path: stringField(body, "path"),
      },
    );
    return res.ok ? json(200, { ok: true }) : apiError(res.status, res.message);
  }
  const found = await findMr(viewer, ns, name, n);
  if (!found) return notFound();
  const body = await jsonBody(request);
  if (!body) return apiError(400, "Expected a JSON body");
  const line = body.line;
  const res = await addComment(viewer, found.mr, {
    body: stringField(body, "body"),
    path: stringField(body, "path"),
    side: stringField(body, "side"),
    line: typeof line === "number" ? line : undefined,
  });
  return res.ok ? json(200, { ok: true }) : apiError(res.status, res.message);
}
