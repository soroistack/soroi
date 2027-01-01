import type { Viewer } from "~/features/accounts/accounts";
import { messages } from "~/features/accounts/accounts";
import {
  apiError,
  apiViewer,
  json,
  jsonBody,
  notFound,
  stringField,
  unauthorized,
} from "~/features/api-v1/server/http";
import {
  commentMergeRequest,
  getMergeRequest,
  listMergeRequests,
  mergeMergeRequest,
  patchMergeRequest,
  postMergeRequest,
} from "~/features/api-v1/server/merge-requests";
import {
  cancelOnePipeline,
  getOnePipeline,
  getPipelines,
  jobLog,
  postPipeline,
  retryOnePipeline,
} from "~/features/api-v1/server/pipelines";
import {
  contents,
  getIntegrations,
  getRepo,
  listRepos,
  postImport,
  postIntegration,
  postRepo,
  postSync,
  putCollaborator,
} from "~/features/api-v1/server/repos";
import { runnerProtocol } from "~/features/api-v1/server/runner-protocol";
import {
  getRegistrationToken,
  putRunnerProjects,
} from "~/features/api-v1/server/runners";
import { getStatuses, postStatus } from "~/features/api-v1/server/statuses";
import { pingWebhook, postWebhook } from "~/features/api-v1/server/webhooks";
import {
  getWorkspaces,
  postWorkspace,
  putWorkspaceMember,
} from "~/features/api-v1/server/workspaces";
import { addKey } from "~/features/ssh-keys/server/service";

interface Route {
  method: string;
  // Segments after /api/v1/. ":x" takes one segment, "*" the rest.
  pattern: string[];
  login: boolean;
  recentSignIn?: true;
  run: (ctx: {
    request: Request;
    viewer: Viewer | null;
    params: string[];
    rest: string[];
  }) => Promise<Response>;
}

function needViewer(viewer: Viewer | null): Viewer {
  if (!viewer) throw new Error("The route needs a login.");
  return viewer;
}

async function postKey(request: Request, viewer: Viewer) {
  const body = await jsonBody(request);
  if (!body) return apiError(400, "Expected a JSON body");
  const res = await addKey(
    viewer.id,
    stringField(body, "name") ?? "",
    stringField(body, "publicKey") ?? "",
  );
  return res.ok ? json(200, res.key) : apiError(res.status, res.message);
}

// API v1 is the public API for the pgit CLI. MCP tools call it too. docs/api-v1.md describes it.
const routes: Route[] = [
  {
    method: "GET",
    pattern: ["user"],
    login: true,
    run: ({ viewer }) =>
      Promise.resolve(
        json(200, {
          username: needViewer(viewer).username,
          isAdmin: needViewer(viewer).isAdmin,
        }),
      ),
  },
  {
    method: "POST",
    pattern: ["user", "keys"],
    login: true,
    recentSignIn: true,
    run: ({ request, viewer }) => postKey(request, needViewer(viewer)),
  },
  {
    method: "GET",
    pattern: ["user", "integrations"],
    login: true,
    run: ({ viewer }) => getIntegrations(needViewer(viewer)),
  },
  {
    method: "POST",
    pattern: ["user", "integrations"],
    login: true,
    run: ({ request, viewer }) => postIntegration(request, needViewer(viewer)),
  },
  {
    method: "GET",
    pattern: ["repos"],
    login: true,
    run: ({ request, viewer }) => listRepos(request, needViewer(viewer)),
  },
  {
    method: "POST",
    pattern: ["repos"],
    login: true,
    run: ({ request, viewer }) => postRepo(request, needViewer(viewer)),
  },
  {
    method: "POST",
    pattern: ["repos", "import"],
    login: true,
    run: ({ request, viewer }) => postImport(request, needViewer(viewer)),
  },
  {
    method: "GET",
    pattern: ["repos", ":ns", ":name"],
    login: false,
    run: ({ viewer, params: [ns = "", name = ""] }) =>
      getRepo(viewer, ns, name),
  },
  {
    method: "GET",
    pattern: ["repos", ":ns", ":name", "contents", "*"],
    login: false,
    run: ({ request, viewer, params: [ns = "", name = ""], rest }) =>
      contents(request, viewer, ns, name, rest),
  },
  {
    method: "POST",
    pattern: ["repos", ":ns", ":name", "sync"],
    login: true,
    run: ({ viewer, params: [ns = "", name = ""] }) =>
      postSync(needViewer(viewer), ns, name),
  },
  {
    method: "PUT",
    pattern: ["repos", ":ns", ":name", "collaborators"],
    login: true,
    run: ({ request, viewer, params: [ns = "", name = ""] }) =>
      putCollaborator(request, needViewer(viewer), ns, name),
  },
  {
    method: "GET",
    pattern: ["repos", ":ns", ":name", "merge_requests"],
    login: false,
    run: ({ request, viewer, params: [ns = "", name = ""] }) =>
      listMergeRequests(request, viewer, ns, name),
  },
  {
    method: "POST",
    pattern: ["repos", ":ns", ":name", "merge_requests"],
    login: true,
    run: ({ request, viewer, params: [ns = "", name = ""] }) =>
      postMergeRequest(request, needViewer(viewer), ns, name),
  },
  {
    method: "GET",
    pattern: ["repos", ":ns", ":name", "merge_requests", ":n"],
    login: false,
    run: ({ viewer, params: [ns = "", name = "", n = ""] }) =>
      getMergeRequest(viewer, ns, name, n),
  },
  {
    method: "PATCH",
    pattern: ["repos", ":ns", ":name", "merge_requests", ":n"],
    login: true,
    run: ({ request, viewer, params: [ns = "", name = "", n = ""] }) =>
      patchMergeRequest(request, needViewer(viewer), ns, name, n),
  },
  {
    method: "POST",
    pattern: ["repos", ":ns", ":name", "merge_requests", ":n", "merge"],
    login: true,
    run: ({ request, viewer, params: [ns = "", name = "", n = ""] }) =>
      mergeMergeRequest(request, needViewer(viewer), ns, name, n),
  },
  {
    method: "POST",
    pattern: ["repos", ":ns", ":name", "merge_requests", ":n", "comments"],
    login: true,
    run: ({ request, viewer, params: [ns = "", name = "", n = ""] }) =>
      commentMergeRequest(request, needViewer(viewer), ns, name, n),
  },
  {
    method: "POST",
    pattern: ["repos", ":ns", ":name", "webhooks"],
    login: true,
    run: ({ request, viewer, params: [ns = "", name = ""] }) =>
      postWebhook(request, needViewer(viewer), ns, name),
  },
  {
    method: "POST",
    pattern: ["repos", ":ns", ":name", "webhooks", ":id", "ping"],
    login: true,
    run: ({ viewer, params: [ns = "", name = "", id = ""] }) =>
      pingWebhook(needViewer(viewer), ns, name, id),
  },
  {
    method: "POST",
    pattern: ["repos", ":ns", ":name", "statuses", ":sha"],
    login: true,
    run: ({ request, viewer, params: [ns = "", name = "", sha = ""] }) =>
      postStatus(request, needViewer(viewer), ns, name, sha),
  },
  {
    method: "GET",
    pattern: ["repos", ":ns", ":name", "statuses", ":sha"],
    login: false,
    run: ({ viewer, params: [ns = "", name = "", sha = ""] }) =>
      getStatuses(viewer, ns, name, sha),
  },
  {
    method: "GET",
    pattern: ["repos", ":ns", ":name", "pipelines"],
    login: false,
    run: ({ request, viewer, params: [ns = "", name = ""] }) =>
      getPipelines(request, viewer, ns, name),
  },
  {
    method: "POST",
    pattern: ["repos", ":ns", ":name", "pipelines"],
    login: true,
    run: ({ request, viewer, params: [ns = "", name = ""] }) =>
      postPipeline(request, needViewer(viewer), ns, name),
  },
  {
    method: "GET",
    pattern: ["repos", ":ns", ":name", "pipelines", ":id"],
    login: false,
    run: ({ viewer, params: [ns = "", name = "", id = ""] }) =>
      getOnePipeline(viewer, ns, name, id),
  },
  {
    method: "POST",
    pattern: ["repos", ":ns", ":name", "pipelines", ":id", "cancel"],
    login: true,
    run: ({ viewer, params: [ns = "", name = "", id = ""] }) =>
      cancelOnePipeline(needViewer(viewer), ns, name, id),
  },
  {
    method: "POST",
    pattern: ["repos", ":ns", ":name", "pipelines", ":id", "retry"],
    login: true,
    run: ({ viewer, params: [ns = "", name = "", id = ""] }) =>
      retryOnePipeline(needViewer(viewer), ns, name, id),
  },
  {
    method: "GET",
    pattern: ["repos", ":ns", ":name", "jobs", ":id", "log"],
    login: false,
    run: ({ request, viewer, params: [ns = "", name = "", id = ""] }) =>
      jobLog(request, viewer, ns, name, id),
  },
  {
    method: "GET",
    pattern: ["runners", "registration_token"],
    login: true,
    recentSignIn: true,
    run: ({ viewer }) => getRegistrationToken(needViewer(viewer)),
  },
  {
    method: "PUT",
    pattern: ["runners", ":id", "projects"],
    login: true,
    run: ({ request, viewer, params: [id = ""] }) =>
      putRunnerProjects(request, needViewer(viewer), id),
  },
  {
    method: "GET",
    pattern: ["workspaces"],
    login: true,
    run: ({ request, viewer }) => getWorkspaces(request, needViewer(viewer)),
  },
  {
    method: "POST",
    pattern: ["workspaces"],
    login: true,
    run: ({ request, viewer }) => postWorkspace(request, needViewer(viewer)),
  },
  {
    method: "PUT",
    pattern: ["workspaces", ":slug", "members"],
    login: true,
    run: ({ request, viewer, params: [slug = ""] }) =>
      putWorkspaceMember(request, needViewer(viewer), slug),
  },
];

function match(pattern: string[], segments: string[]) {
  const params: string[] = [];
  for (const [i, part] of pattern.entries()) {
    if (part === "*")
      return segments.length > i ? { params, rest: segments.slice(i) } : null;
    const segment = segments[i];
    if (segment === undefined) return null;
    if (part.startsWith(":")) params.push(segment);
    else if (part !== segment) return null;
  }
  return segments.length === pattern.length ? { params, rest: [] } : null;
}

function segmentsOf(request: Request) {
  const path = new URL(request.url).pathname.replace(/^\/api\/v1\/?/, "");
  return path.split("/").filter(Boolean).map(decodeURIComponent);
}

async function dispatch(
  request: Request,
  segments: string[],
  viewer: Viewer | null,
  recentSignIn: boolean,
) {
  let methodMismatch = false;
  for (const route of routes) {
    const found = match(route.pattern, segments);
    if (!found) continue;
    if (route.method !== request.method) {
      methodMismatch = true;
      continue;
    }
    if (route.login && !viewer) return unauthorized();
    if (route.recentSignIn && !recentSignIn)
      return apiError(403, messages.confirmSignIn);
    return route.run({ request, viewer, ...found });
  }
  return methodMismatch ? apiError(405, "Method not allowed") : notFound();
}

export async function handleApiV1(request: Request) {
  const segments = segmentsOf(request);
  const protocol = runnerProtocol(request, segments);
  if (protocol) return protocol;
  const auth = await apiViewer(request);
  if (!auth.ok) return unauthorized();
  return dispatch(request, segments, auth.viewer, auth.recentSignIn);
}

// MCP runs its tools as the person that Soroi Account vouched for. The request carries no
// credentials, and the runner protocol stays out of reach.
export function handleApiV1AsViewer(request: Request, viewer: Viewer) {
  return dispatch(request, segmentsOf(request), viewer, false);
}
