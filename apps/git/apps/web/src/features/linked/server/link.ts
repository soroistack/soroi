import type { Viewer } from "~/features/accounts/accounts";
import type { Failure } from "~/features/repos/server/service";
import { eq } from "drizzle-orm";
import { providerName } from "~/features/integrations/integrations";
import {
  gitBase,
  onAccountHost,
} from "~/features/integrations/server/provider-api";
import { own } from "~/features/integrations/server/service";
import { providerOps } from "~/features/linked/server/ops";
import { remotePath } from "~/features/linked/server/remote-path";
import { cleanRemoteUrl } from "~/features/mirrors/server/remote";
import {
  fetchFrom,
  setHeadFromRemote,
} from "~/features/mirrors/server/service";
import { repos } from "~/features/repos/server/schema";
import {
  createRepo,
  deleteRepo,
  repoById,
} from "~/features/repos/server/service";
import { db } from "~/platform/db";

const fail = (status: Failure["status"], message: string): Failure => ({
  ok: false,
  status,
  message,
});

export interface LinkInput {
  url?: string;
  integrationId?: number;
  name?: string;
  namespace?: string;
  description?: string;
  isPrivate?: boolean;
}

// Creates a repo whose code lives in an original on GitHub or GitLab. It looks the original up with the
// viewer's connected account, copies every branch and tag, and keeps the link. Later reads fetch from
// the original and pushes go to it first. A failed fetch removes the new repo again.
export async function linkRepo(viewer: Viewer, input: LinkInput) {
  if (!input.integrationId)
    return fail(
      400,
      "Pick a connected GitHub or GitLab account to link through",
    );
  const row = await own(viewer, input.integrationId);
  if (!row) return fail(404, "Not found");
  const name = providerName(row.provider);
  const url = cleanRemoteUrl(input.url ?? "");
  if (!url || !onAccountHost(row, url))
    return fail(
      400,
      "That repository is not on the connected account's server",
    );
  const ops = providerOps(row, {
    path: remotePath(url, gitBase(row)),
    projectId: 0,
  });
  const info = await ops.lookup();
  if (!info.ok)
    return info.status === 404
      ? fail(
          400,
          `${name} has no repository at that address that ${row.login} can read`,
        )
      : info;
  const cloneUrl = cleanRemoteUrl(info.data.cloneUrl);
  if (!cloneUrl || !onAccountHost(row, cloneUrl))
    return fail(
      400,
      "That repository is not on the connected account's server",
    );

  const wanted = (input.name ?? "").trim();
  const created = await createRepo(viewer, {
    namespace: input.namespace,
    name: wanted !== "" ? wanted : (info.data.path.split("/").pop() ?? ""),
    description: input.description ?? info.data.description,
    isPrivate: input.isPrivate,
  });
  if (!created.ok) return created;
  const repo = created.repo;
  const fetched = await fetchFrom(repo.dir, cloneUrl, row.token);
  if (!fetched.ok) {
    console.warn("link failed", cloneUrl, fetched.code);
    await deleteRepo(repo, "admin");
    return fail(
      400,
      `Could not fetch from ${name}. Check that ${row.login} can read the repository`,
    );
  }
  await setHeadFromRemote(repo.dir, cloneUrl, row.token);
  const now = new Date();
  await db
    .update(repos)
    .set({
      pushedAt: now,
      linkIntegrationId: row.id,
      linkProvider: row.provider,
      linkPath: info.data.path,
      linkProjectId: info.data.projectId,
      linkUrl: cloneUrl,
      linkWebUrl: info.data.webUrl,
      linkSyncedAt: now,
      linkError: "",
    })
    .where(eq(repos.id, repo.id));
  const fresh = await repoById(repo.id);
  if (!fresh) throw new Error("The linked repo is missing.");
  return { ok: true as const, repo: fresh };
}
