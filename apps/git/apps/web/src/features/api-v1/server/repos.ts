import type { Viewer } from "~/features/accounts/accounts";
import type { Repo } from "~/features/repos/server/service";
import {
  apiError,
  json,
  jsonBody,
  notFound,
  stringField,
} from "~/features/api-v1/server/http";
import { rawBlob } from "~/features/browse/server/blob";
import { resolveRefPath } from "~/features/browse/server/refs";
import {
  connect,
  listIntegrations,
} from "~/features/integrations/server/service";
import { linkRepo } from "~/features/linked/server/link";
import { syncLinked } from "~/features/linked/server/sync";
import { importRepo, syncMirror } from "~/features/mirrors/server/service";
import { roleAtLeast } from "~/features/repos/repos";
import { cloneUrls, webUrl } from "~/features/repos/server/clone-urls";
import {
  createRepo,
  defaultBranch,
  findRepo,
  listForViewer,
  setCollaborator,
} from "~/features/repos/server/service";

async function repoJson(repo: Repo) {
  const urls = cloneUrls(repo.namespace, repo.name);
  return {
    namespace: repo.namespace,
    name: repo.name,
    fullName: `${repo.namespace}/${repo.name}`,
    description: repo.description,
    isPrivate: repo.isPrivate,
    defaultBranch: await defaultBranch(repo.dir),
    webUrl: webUrl(repo.namespace, repo.name),
    cloneHttp: urls.http,
    cloneSsh: urls.ssh,
    linked: repo.linkProvider
      ? {
          provider: repo.linkProvider,
          path: repo.linkPath,
          webUrl: repo.linkWebUrl,
        }
      : undefined,
  };
}

export async function listRepos(request: Request, viewer: Viewer) {
  const workspace = new URL(request.url).searchParams.get("workspace");
  const repos = await listForViewer(viewer, workspace);
  return json(200, await Promise.all(repos.map(repoJson)));
}

export async function postRepo(request: Request, viewer: Viewer) {
  const body = await jsonBody(request);
  if (!body) return apiError(400, "Expected a JSON body");
  const isPrivate = body.isPrivate;
  const res = await createRepo(viewer, {
    name: stringField(body, "name") ?? "",
    namespace: stringField(body, "namespace"),
    description: stringField(body, "description") ?? "",
    isPrivate: typeof isPrivate === "boolean" ? isPrivate : true,
  });
  if (!res.ok) return apiError(res.status, res.message);
  return json(200, await repoJson(res.repo));
}

// Imports from an https remote, optionally as a mirror or through a connected account.
export async function postImport(request: Request, viewer: Viewer) {
  const body = await jsonBody(request);
  if (!body) return apiError(400, "Expected a JSON body");
  const integrationId = body.integrationId;
  if (body.link === true) {
    const linked = await linkRepo(viewer, {
      url: stringField(body, "url") ?? "",
      integrationId: typeof integrationId === "number" ? integrationId : 0,
      name: stringField(body, "name") ?? "",
      namespace: stringField(body, "namespace"),
      description: stringField(body, "description"),
      isPrivate:
        typeof body.isPrivate === "boolean" ? body.isPrivate : undefined,
    });
    if (!linked.ok) return apiError(linked.status, linked.message);
    return json(200, await repoJson(linked.repo));
  }
  const res = await importRepo(viewer, {
    url: stringField(body, "url") ?? "",
    token: stringField(body, "token") ?? "",
    mirror: body.mirror === true,
    name: stringField(body, "name") ?? "",
    namespace: stringField(body, "namespace"),
    description: stringField(body, "description") ?? "",
    isPrivate: typeof body.isPrivate === "boolean" ? body.isPrivate : undefined,
    integrationId: typeof integrationId === "number" ? integrationId : 0,
  });
  if (!res.ok) return apiError(res.status, res.message);
  return json(200, await repoJson(res.repo));
}

export async function getRepo(viewer: Viewer | null, ns: string, name: string) {
  const found = await findRepo(viewer, ns, name);
  return found ? json(200, await repoJson(found.repo)) : notFound();
}

// One file as text, for tools that read code like the MCP server.
export async function contents(
  request: Request,
  viewer: Viewer | null,
  ns: string,
  name: string,
  path: string[],
) {
  const found = await findRepo(viewer, ns, name);
  if (!found) return notFound();
  const asked = new URL(request.url).searchParams.get("ref") ?? "";
  const ref = asked === "" ? await defaultBranch(found.repo.dir) : asked;
  const resolved = await resolveRefPath(found.repo.dir, [
    ...ref.split("/"),
    ...path,
  ]);
  if (!resolved?.path) return notFound();
  const data = await rawBlob(found.repo.dir, resolved.commit, resolved.path);
  if (!data) return notFound();
  return new Response(new Uint8Array(data), {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

export async function putCollaborator(
  request: Request,
  viewer: Viewer,
  ns: string,
  name: string,
) {
  const found = await findRepo(viewer, ns, name);
  if (!found) return notFound();
  const body = await jsonBody(request);
  if (!body) return apiError(400, "Expected a JSON body");
  const res = await setCollaborator(
    found.repo,
    found.role,
    stringField(body, "username") ?? "",
    stringField(body, "role") ?? "",
  );
  return res.ok ? json(200, { ok: true }) : apiError(res.status, res.message);
}

// Fetches a mirror or a linked repo from its source now.
export async function postSync(viewer: Viewer, ns: string, name: string) {
  const found = await findRepo(viewer, ns, name);
  if (!found) return notFound();
  if (!roleAtLeast(found.role, "write"))
    return apiError(403, "You do not have access");
  const res = found.repo.linkProvider
    ? await syncLinked(found.repo, { actor: viewer })
    : await syncMirror(found.repo);
  return res.ok
    ? json(200, { changed: res.changed })
    : apiError(res.status, res.message);
}

export async function getIntegrations(viewer: Viewer) {
  return json(200, await listIntegrations(viewer));
}

// Connects a GitHub or GitLab account, like Settings, Integrations. The token is never sent back.
export async function postIntegration(request: Request, viewer: Viewer) {
  const body = await jsonBody(request);
  if (!body) return apiError(400, "Expected a JSON body");
  const res = await connect(viewer, {
    provider: stringField(body, "provider") ?? "",
    baseUrl: stringField(body, "baseUrl") ?? "",
    token: stringField(body, "token") ?? "",
  });
  return res.ok
    ? json(200, res.integration)
    : apiError(res.status, res.message);
}
