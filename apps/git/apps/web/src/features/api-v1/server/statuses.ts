import type { Viewer } from "~/features/accounts/accounts";
import {
  apiError,
  json,
  jsonBody,
  notFound,
  stringField,
} from "~/features/api-v1/server/http";
import { combine } from "~/features/checks/checks";
import { setStatus, statusesFor } from "~/features/checks/server/service";
import { roleAtLeast } from "~/features/repos/repos";
import { findRepo } from "~/features/repos/server/service";

export async function postStatus(
  request: Request,
  viewer: Viewer,
  ns: string,
  name: string,
  sha: string,
) {
  const found = await findRepo(viewer, ns, name);
  if (!found) return notFound();
  if (!roleAtLeast(found.role, "write"))
    return apiError(403, "You do not have access");
  const body = await jsonBody(request);
  if (!body) return apiError(400, "Expected a JSON body");
  const res = await setStatus(found.repo.id, viewer.id, sha, {
    state: stringField(body, "state"),
    context: stringField(body, "context"),
    description: stringField(body, "description"),
    targetUrl: stringField(body, "target_url"),
  });
  return res.ok ? json(200, res.status) : apiError(res.status, res.message);
}

export async function getStatuses(
  viewer: Viewer | null,
  ns: string,
  name: string,
  sha: string,
) {
  const found = await findRepo(viewer, ns, name);
  if (!found) return notFound();
  const statuses = await statusesFor(found.repo.id, sha);
  return json(200, { state: combine(statuses.map((s) => s.state)), statuses });
}
