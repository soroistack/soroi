import type { Viewer } from "~/features/accounts/accounts";
import { z } from "zod/v4";
import { TOKEN_PREFIX } from "~/features/access-tokens/access-tokens";
import { userByToken } from "~/features/access-tokens/server/service";
import { messages } from "~/features/accounts/accounts";
import { checkPassword, userById } from "~/features/accounts/server/service";
import { refsChanged } from "~/features/events/server/service";
import { releasePush } from "~/features/linked/server/push";
import { freshen } from "~/features/linked/server/sync";
import { jobByToken } from "~/features/pipelines/server/runners";
import { repoMessages, roleAtLeast } from "~/features/repos/repos";
import {
  findRepo,
  markPushed,
  repoById,
} from "~/features/repos/server/service";
import { userByFingerprint } from "~/features/ssh-keys/server/service";
import { suiteMode } from "~/platform/env";

export const authorizeInput = z.object({
  protocol: z.enum(["http", "ssh"]),
  username: z.string().optional(),
  password: z.string().optional(),
  keyFingerprint: z.string().optional(),
  // "namespace/name". Without it the call only checks who the credentials belong to.
  repo: z.string().optional(),
  service: z.enum(["git-upload-pack", "git-receive-pack"]).optional(),
  // Set before refs are advertised. A linked repo then fetches from its original when its copy is old.
  fresh: z.boolean().optional(),
});

type Decision =
  | {
      allow: true;
      user: { id: string; username: string } | null;
      // linked: pushes go to the original first, through gitd's pre-receive hook.
      repo: { id: number; dir: string; linked: boolean } | null;
    }
  | { allow: false; status: 401 | 403 | 404; message: string };

const deny = (status: 401 | 403 | 404, message: string): Decision => ({
  allow: false,
  status,
  message,
});

// Who the credentials belong to. Undefined means none were sent; null means they are wrong.
async function credentialsUser(
  input: z.infer<typeof authorizeInput>,
): Promise<Viewer | null | undefined> {
  if (input.protocol === "ssh") {
    return input.keyFingerprint
      ? userByFingerprint(input.keyFingerprint)
      : null;
  }
  if (input.password === undefined) return undefined;
  // A token works with any username. Git clients put something in that field.
  if (input.password.startsWith(TOKEN_PREFIX))
    return userByToken(input.password);
  return checkPassword(input.username ?? "", input.password);
}

// Decides one git request for gitd: may these credentials run this service on this repo?
export async function authorize(
  input: z.infer<typeof authorizeInput>,
): Promise<Decision> {
  if (input.protocol === "http" && input.password?.startsWith("pgj_"))
    return authorizeJob(input, input.password);
  // Soroi users have no Git password. A 403 shows the reason, where a 401 makes git ask again.
  if (
    suiteMode &&
    input.protocol === "http" &&
    input.password !== undefined &&
    !input.password.startsWith(TOKEN_PREFIX)
  )
    return deny(403, messages.suitePassword);
  const viewer = await credentialsUser(input);
  if (viewer === null) return deny(401, "Authentication required");
  const user = viewer ? { id: viewer.id, username: viewer.username } : null;
  if (!input.repo)
    return viewer
      ? { allow: true, user, repo: null }
      : deny(401, "Authentication required");

  const [namespace = "", name = "", ...extra] = input.repo.split("/");
  const found =
    extra.length === 0 ? await findRepo(viewer ?? null, namespace, name) : null;
  // Anonymous clients get 401, so git asks for credentials before it gives up on a private repo.
  if (!found)
    return viewer
      ? deny(404, "Repository not found")
      : deny(401, "Authentication required");
  if (input.service === "git-receive-pack") {
    if (!roleAtLeast(found.role, "write")) {
      return viewer
        ? deny(403, "You do not have write access to this repository")
        : deny(401, "Authentication required");
    }
    if (found.repo.mirrorUrl) return deny(403, repoMessages.mirrorPush);
  }
  const linked = found.repo.linkProvider !== "";
  if (linked && input.fresh) await freshen(found.repo);
  return {
    allow: true,
    user,
    repo: { id: found.repo.id, dir: found.repo.dir, linked },
  };
}

// A running CI job clones its own repo with its job token. It can only read, and only that repo.
async function authorizeJob(
  input: z.infer<typeof authorizeInput>,
  token: string,
): Promise<Decision> {
  const job = await jobByToken(token);
  if (!job) return deny(401, "Authentication required");
  if (!input.repo) return deny(401, "Authentication required");
  if (input.service !== "git-upload-pack")
    return deny(403, "A job token can only read");
  const repo = await repoById(job.repoId);
  const [namespace = "", name = "", ...extra] = input.repo.split("/");
  const same =
    repo &&
    extra.length === 0 &&
    repo.namespace.toLowerCase() === namespace.toLowerCase() &&
    repo.name.toLowerCase() === name.toLowerCase();
  if (!repo || !same) return deny(404, "Repository not found");
  return {
    allow: true,
    user: null,
    repo: { id: repo.id, dir: repo.dir, linked: false },
  };
}

export const pushedInput = z.object({
  repoId: z.number().int(),
  userId: z.string().nullable().optional(),
  // Set for a linked repo. It frees the lock that the push took when it went to the original.
  pushId: z.string().optional(),
  changes: z.array(
    z.object({ ref: z.string(), before: z.string(), after: z.string() }),
  ),
});

// Runs what follows a push: push time, merge request updates, webhooks and pipelines. gitd waits for
// the answer before it ends the client's push, so the next request sees the new state.
export async function pushed(input: z.infer<typeof pushedInput>) {
  releasePush(input.repoId, input.pushId);
  const repo = await repoById(input.repoId);
  if (!repo) return { ok: false as const };
  if (input.changes.length === 0) return { ok: true as const };
  await markPushed(repo.id);
  const pusher = input.userId ? await userById(input.userId) : null;
  await refsChanged(repo, pusher, input.changes);
  return { ok: true as const };
}
