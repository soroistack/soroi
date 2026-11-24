import type { Viewer } from "~/features/accounts/accounts";
import {
  apiError,
  json,
  jsonBody,
  notFound,
  stringField,
} from "~/features/api-v1/server/http";
import { pingPayload } from "~/features/events/server/service";
import { roleAtLeast } from "~/features/repos/repos";
import { findRepo } from "~/features/repos/server/service";
import { createHook, ping } from "~/features/webhooks/server/service";

// Hooks are for repo admins. A hidden repo is a 404, a visible one without admin a 403.
async function adminRepo(viewer: Viewer, ns: string, name: string) {
  const found = await findRepo(viewer, ns, name);
  if (!found) return { ok: false as const, response: notFound() };
  if (!roleAtLeast(found.role, "admin"))
    return {
      ok: false as const,
      response: apiError(403, "You do not have access"),
    };
  return { ok: true as const, repo: found.repo };
}

export async function postWebhook(
  request: Request,
  viewer: Viewer,
  ns: string,
  name: string,
) {
  const found = await adminRepo(viewer, ns, name);
  if (!found.ok) return found.response;
  const body = await jsonBody(request);
  if (!body) return apiError(400, "Expected a JSON body");
  const res = await createHook(found.repo.id, {
    url: stringField(body, "url"),
    secret: stringField(body, "secret"),
    events: body.events,
  });
  return res.ok ? json(200, { id: res.id }) : apiError(res.status, res.message);
}

export async function pingWebhook(
  viewer: Viewer,
  ns: string,
  name: string,
  id: string,
) {
  const found = await adminRepo(viewer, ns, name);
  if (!found.ok) return found.response;
  await ping(found.repo.id, Number(id), pingPayload(found.repo, viewer));
  return json(200, { ok: true });
}
