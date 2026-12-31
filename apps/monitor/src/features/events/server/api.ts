import { checkProjectKey, keyFromRequest } from "@soroi/suite/project-keys";
import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import {
  eventSchema,
  reportSchema,
  toNormalizedEvent,
  toNormalizedReport,
} from "~/features/events/protocol";
import { ingestEvent } from "~/features/events/server/ingest";
import { createProject } from "~/features/projects/server/create-project";
import { saveReport } from "~/features/reports/server/reports";
import { db } from "~/platform/db";
import { pool } from "~/platform/postgres";
import { project } from "~/platform/schema";

// Browsers send events from any origin. The key in the DSN and the Soroi public key are public by design.
export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, X-Monitor-Key, X-Hibi-Key, X-Soroi-Key",
  "Access-Control-Max-Age": "86400",
};

// Without it, a GET on a POST-only API route renders the app shell. The page then fails to hydrate.
export const methodNotAllowed = () =>
  new Response("Method Not Allowed", {
    status: 405,
    headers: { ...CORS_HEADERS, Allow: "POST, OPTIONS" },
  });

const MAX_BODY_BYTES = 512 * 1024;

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: CORS_HEADERS });
}

function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() ?? null;
}

type Parsed<T> = { projectId: string; data: T } | { response: Response };
type Authorized = { projectId: string } | { response: Response };

// DSN endpoints check the project's own key from the DSN.
function authorizeDsn(request: Request, projectId: string): Authorized {
  // The browser SDK sends the key in the URL, so sendBeacon works without headers.
  const key =
    request.headers.get("x-monitor-key") ??
    // Apps released before the rename to Monitor send this header.
    request.headers.get("x-hibi-key") ??
    new URL(request.url).searchParams.get("key");
  const found = db
    .select({ id: project.id, publicKey: project.publicKey })
    .from(project)
    .where(eq(project.id, projectId))
    .get();
  if (!found || key !== found.publicKey) {
    return {
      response: json(
        { error: "Unknown project or wrong key. Check the DSN." },
        401,
      ),
    };
  }
  return { projectId: found.id };
}

// SDK endpoints take a Soroi project key. ?project= names a project of the key's workspace.
// Without it, events go to the key's own project, made on the first event.
async function authorizeKey(request: Request): Promise<Authorized> {
  const check = await checkProjectKey(
    (sql, params) => pool.query(sql, params),
    keyFromRequest(request),
    "errors",
  );
  if (!check.ok)
    return { response: json({ error: check.error }, check.status) };
  const key = check.key;
  const named = new URL(request.url).searchParams.get("project");
  if (named) {
    const found = db
      .select({ id: project.id, workspaceId: project.workspaceId })
      .from(project)
      .where(eq(project.id, named))
      .get();
    if (!found || found.workspaceId !== key.workspaceId) {
      return {
        response: json(
          { error: `No Monitor project "${named}" in the key's workspace.` },
          404,
        ),
      };
    }
    return { projectId: found.id };
  }
  const linked = db
    .select({ id: project.id })
    .from(project)
    .where(eq(project.soroiKeyId, key.id))
    .get();
  if (linked) return { projectId: linked.id };
  const created = createProject(db, {
    workspaceId: key.workspaceId,
    name: key.name,
    platform: "javascript",
    soroiKeyId: key.id,
  });
  return { projectId: created.id };
}

async function readBody<T>(
  request: Request,
  authorized: Authorized,
  schema: z.ZodType<T>,
): Promise<Parsed<T>> {
  if ("response" in authorized) return authorized;
  const body = await request.text();
  if (body.length > MAX_BODY_BYTES) {
    return {
      response: json({ error: "The body is larger than 512 KB." }, 413),
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return { response: json({ error: "The body is not JSON." }, 400) };
  }
  const result = schema.safeParse(parsed);
  if (!result.success) {
    return { response: json({ error: z.prettifyError(result.error) }, 400) };
  }
  return { projectId: authorized.projectId, data: result.data };
}

async function storeEvent(request: Request, authorized: Authorized) {
  const body = await readBody(request, authorized, eventSchema);
  if ("response" in body) return body.response;
  const normalized = toNormalizedEvent(
    body.data,
    new Date(),
    clientIp(request),
  );
  const { issueId, outcome } = ingestEvent(db, body.projectId, normalized);
  return json({ id: normalized.eventId, issueId, outcome });
}

async function storeReport(request: Request, authorized: Authorized) {
  const body = await readBody(request, authorized, reportSchema);
  if ("response" in body) return body.response;
  const id = saveReport(
    db,
    body.projectId,
    toNormalizedReport(body.data, new Date()),
  );
  return json({ id });
}

export function handleEvent(request: Request, projectId: string) {
  return storeEvent(request, authorizeDsn(request, projectId));
}

export function handleReport(request: Request, projectId: string) {
  return storeReport(request, authorizeDsn(request, projectId));
}

export async function handleSdkEvent(request: Request) {
  return storeEvent(request, await authorizeKey(request));
}

export async function handleSdkReport(request: Request) {
  return storeReport(request, await authorizeKey(request));
}
