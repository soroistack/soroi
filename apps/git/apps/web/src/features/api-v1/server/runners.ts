import type { Viewer } from "~/features/accounts/accounts";
import {
  apiError,
  json,
  jsonBody,
  notFound,
  stringField,
} from "~/features/api-v1/server/http";
import {
  manageableRunner,
  pushableProjects,
  registrationToken,
  setRunnerProjects,
} from "~/features/pipelines/server/runners";

export async function getRegistrationToken(viewer: Viewer) {
  return json(200, { token: await registrationToken(viewer.id) });
}

// Repos come by full name, because API v1 has no repo ids.
export async function putRunnerProjects(
  request: Request,
  viewer: Viewer,
  id: string,
) {
  const runner = await manageableRunner(viewer, Number(id));
  if (!runner) return notFound();
  const body = await jsonBody(request);
  if (!body) return apiError(400, "Expected a JSON body");
  const names = Array.isArray(body.repos) ? body.repos : [];
  const byName = new Map(
    (await pushableProjects(viewer)).map((p) => [p.fullName, p.id]),
  );
  const ids: number[] = [];
  for (const name of names) {
    const repoId = typeof name === "string" ? byName.get(name) : undefined;
    if (repoId === undefined)
      return apiError(400, "You can only pick projects you can push to");
    ids.push(repoId);
  }
  const res = await setRunnerProjects(
    viewer,
    runner.id,
    stringField(body, "scope") ?? "",
    ids,
  );
  return res.ok ? json(200, { ok: true }) : apiError(res.status, res.message);
}
