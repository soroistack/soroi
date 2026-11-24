import {
  apiError,
  bearerToken,
  json,
  jsonBody,
  stringField,
} from "~/features/api-v1/server/http";
import {
  appendLog,
  finishJob,
  jobByToken,
  registerRunner,
  requestJob,
  runnerByToken,
} from "~/features/pipelines/server/runners";

// The runner protocol (docs/runner-protocol.md). A runner proves itself with a runner token and a job
// with its job token, never with a session or a user token.

const maxChunk = 1024 * 1024;

const unauthorized = () => apiError(401, "Authentication required");

async function register(request: Request) {
  const body = await jsonBody(request);
  if (!body) return apiError(400, "Expected a JSON body");
  const labels = Array.isArray(body.labels)
    ? body.labels.filter((l): l is string => typeof l === "string")
    : [];
  const res = await registerRunner({
    token: stringField(body, "token") ?? "",
    name: stringField(body, "name") ?? "",
    labels,
    executor: stringField(body, "executor") ?? "",
    version: stringField(body, "version") ?? "",
  });
  return res.ok
    ? json(201, { id: res.id, token: res.token })
    : apiError(res.status, res.message);
}

async function request(req: Request) {
  // The body is optional. A runner that sends concurrency shows its real capacity in the runners view.
  let concurrency = 1;
  try {
    const body: unknown = JSON.parse(await req.text());
    if (body && typeof body === "object" && "concurrency" in body) {
      const value = body.concurrency;
      if (typeof value === "number") concurrency = value;
    }
  } catch {
    // No body or not JSON: one job at a time.
  }
  const runner = await runnerByToken(
    bearerToken(req.headers) ?? "",
    concurrency,
  );
  if (!runner) return unauthorized();
  const job = await requestJob(runner, req.signal);
  return job ? json(200, job) : new Response(null, { status: 204 });
}

// The job token must belong to the job in the URL.
async function jobOf(req: Request, id: string) {
  const job = await jobByToken(bearerToken(req.headers) ?? "");
  return job && String(job.id) === id ? job : null;
}

async function log(req: Request, id: string) {
  const job = await jobOf(req, id);
  if (!job) return unauthorized();
  const chunk = new Uint8Array(await req.arrayBuffer());
  if (chunk.length > maxChunk)
    return apiError(400, "A log chunk can be up to 1 MB");
  return json(200, { cancel: await appendLog(job, chunk) });
}

async function finish(req: Request, id: string) {
  const job = await jobOf(req, id);
  if (!job) return unauthorized();
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(await req.text());
    if (!parsed || typeof parsed !== "object") throw new Error("not an object");
    body = parsed as Record<string, unknown>;
  } catch {
    return apiError(400, "Invalid JSON body");
  }
  const exitCode = typeof body.exitCode === "number" ? body.exitCode : 0;
  const res = await finishJob(job, stringField(body, "state") ?? "", exitCode);
  return res.ok ? json(200, { ok: true }) : apiError(res.status, res.message);
}

// Answers a runner protocol path, or null when the path is not one.
export function runnerProtocol(req: Request, segments: string[]) {
  if (req.method !== "POST") return null;
  const [first, second, third, fourth, ...rest] = segments;
  if (rest.length > 0) return null;
  if (first === "runners" && second === "register" && third === undefined)
    return register(req);
  if (first !== "runner" || second !== "jobs" || !third) return null;
  if (third === "request" && fourth === undefined) return request(req);
  if (fourth === "log") return log(req, third);
  if (fourth === "finish") return finish(req, third);
  return null;
}
