import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import {
  eventSchema,
  reportSchema,
  toNormalizedEvent,
  toNormalizedReport,
} from "~/features/events/protocol";
import { ingestEvent } from "~/features/events/server/ingest";
import { saveReport } from "~/features/reports/server/reports";
import { db } from "~/platform/db";
import { project } from "~/platform/schema";

// Browsers send events from any origin. The key in the DSN is public by design.
export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Hibi-Key",
  "Access-Control-Max-Age": "86400",
};

const MAX_BODY_BYTES = 512 * 1024;

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: CORS_HEADERS });
}

function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() ?? null;
}

type Parsed<T> = { projectId: string; data: T } | { response: Response };

// Both endpoints check the project key from the DSN, then parse one JSON body.
async function readBody<T>(
  request: Request,
  projectId: string,
  schema: z.ZodType<T>,
): Promise<Parsed<T>> {
  // The browser SDK sends the key in the URL, so sendBeacon works without headers.
  const key =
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
  return { projectId: found.id, data: result.data };
}

export async function handleEvent(request: Request, projectId: string) {
  const body = await readBody(request, projectId, eventSchema);
  if ("response" in body) return body.response;
  const normalized = toNormalizedEvent(
    body.data,
    new Date(),
    clientIp(request),
  );
  const { issueId, outcome } = ingestEvent(db, body.projectId, normalized);
  return json({ id: normalized.eventId, issueId, outcome });
}

export async function handleReport(request: Request, projectId: string) {
  const body = await readBody(request, projectId, reportSchema);
  if ("response" in body) return body.response;
  const id = saveReport(
    db,
    body.projectId,
    toNormalizedReport(body.data, new Date()),
  );
  return json({ id });
}
