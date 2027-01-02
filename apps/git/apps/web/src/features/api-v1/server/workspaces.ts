import type { Viewer } from "~/features/accounts/accounts";
import {
  apiError,
  json,
  jsonBody,
  stringField,
} from "~/features/api-v1/server/http";
import {
  createWorkspace,
  listWorkspaces,
  setMember,
} from "~/features/workspaces/server/service";

export async function getWorkspaces(request: Request, viewer: Viewer) {
  const slug = new URL(request.url).searchParams.get("workspace");
  const workspaces = await listWorkspaces(viewer);
  return json(
    200,
    slug === null ? workspaces : workspaces.filter((w) => w.slug === slug),
  );
}

export async function postWorkspace(request: Request, viewer: Viewer) {
  const body = await jsonBody(request);
  if (!body) return apiError(400, "Expected a JSON body");
  const res = await createWorkspace(viewer, {
    slug: stringField(body, "slug"),
    name: stringField(body, "name"),
  });
  return res.ok ? json(200, res.workspace) : apiError(res.status, res.message);
}

export async function putWorkspaceMember(
  request: Request,
  viewer: Viewer,
  slug: string,
) {
  const body = await jsonBody(request);
  if (!body) return apiError(400, "Expected a JSON body");
  const res = await setMember(
    viewer,
    slug,
    stringField(body, "username") ?? "",
    stringField(body, "role") ?? "",
  );
  return res.ok ? json(200, { ok: true }) : apiError(res.status, res.message);
}
