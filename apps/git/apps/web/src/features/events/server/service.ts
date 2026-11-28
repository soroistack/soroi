import type { MrAction } from "~/features/merge-requests/merge-requests";
import type {
  MergeRequest,
  RefChange,
} from "~/features/merge-requests/server/service";
import type { Repo } from "~/features/repos/server/service";
import { log, rangeLog } from "~/features/browse/server/log";
import {
  syncAfterPush,
  ZERO_SHA,
} from "~/features/merge-requests/server/service";
import { createForPush } from "~/features/pipelines/server/service";
import { webUrl } from "~/features/repos/server/clone-urls";
import { fire } from "~/features/webhooks/server/service";

// What follows a push, a mirror sync or an in-app merge: merge request updates, webhooks and pipelines.

interface Actor {
  id: string;
  username: string;
}

function repoInfo(repo: Repo) {
  const url = webUrl(repo.namespace, repo.name);
  return {
    full_name: `${repo.namespace}/${repo.name}`,
    name: repo.name,
    owner: repo.namespace,
    url,
    clone_url: `${url}.git`,
    private: repo.isPrivate,
  };
}

const userInfo = (actor: Actor | null) =>
  actor ? { username: actor.username } : null;

const maxPayloadCommits = 20;

async function pushPayload(repo: Repo, pusher: Actor | null, c: RefChange) {
  const info = repoInfo(repo);
  const created = c.before === ZERO_SHA;
  const deleted = c.after === ZERO_SHA;
  let commits: { id: string; message: string; author: string; url: string }[] =
    [];
  if (!deleted && !c.ref.startsWith("refs/tags/")) {
    const list = created
      ? (await log(repo.dir, c.after, "", 0, maxPayloadCommits)).commits
      : await rangeLog(repo.dir, c.before, c.after, maxPayloadCommits);
    commits = list.map((cm) => ({
      id: cm.sha,
      message: cm.subject,
      author: cm.authorName,
      url: `${info.url}/commit/${cm.sha}`,
    }));
  }
  return {
    event: "push",
    ref: c.ref,
    before: c.before,
    after: c.after,
    created,
    deleted,
    commits,
    repository: info,
    pusher: userInfo(pusher),
  };
}

// Sends a merge_request webhook.
export async function mergeRequestEvent(
  repo: Repo,
  sender: Actor | null,
  mr: MergeRequest,
  action: MrAction,
) {
  const info = repoInfo(repo);
  await fire(repo.id, "merge_request", {
    event: "merge_request",
    action,
    merge_request: {
      number: mr.number,
      title: mr.title,
      state: mr.state,
      source_branch: mr.sourceBranch,
      target_branch: mr.targetBranch,
      head_sha: mr.headSha,
      author: mr.author,
      url: `${info.url}/merge_requests/${mr.number}`,
    },
    repository: info,
    sender: userInfo(sender),
  });
}

// Runs after every push, mirror sync and in-app merge. A null pusher means a mirror sync, which
// starts no pipelines, so a mirror never runs CI by surprise.
export async function refsChanged(
  repo: Repo,
  pusher: Actor | null,
  changes: RefChange[],
) {
  const updates = await syncAfterPush(repo, changes);
  for (const c of changes) {
    await fire(repo.id, "push", await pushPayload(repo, pusher, c));
  }
  for (const u of updates)
    await mergeRequestEvent(repo, pusher, u.mr, u.action);
  if (!pusher) return;
  for (const c of changes) {
    if (c.after === ZERO_SHA) continue;
    try {
      await createForPush(repo, c.ref, c.after, pusher.id);
    } catch (error) {
      console.error("create pipeline", repo.id, c.ref, error);
    }
  }
}

// The body of a test delivery.
export function pingPayload(repo: Repo, sender: Actor | null) {
  return {
    event: "ping",
    repository: repoInfo(repo),
    sender: userInfo(sender),
  };
}
