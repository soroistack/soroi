import { eq } from "drizzle-orm";
import { z } from "zod/v4";
import { eventSchema, toNormalizedEvent } from "~/features/events/protocol";
import { ingestEvent } from "~/features/events/server/ingest";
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

export async function handleEvent(request: Request, projectId: string) {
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
    return json({ error: "Unknown project or wrong key. Check the DSN." }, 401);
  }

  const body = await request.text();
  if (body.length > MAX_BODY_BYTES) {
    return json({ error: "The event is larger than 512 KB." }, 413);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return json({ error: "The body is not JSON." }, 400);
  }
  const result = eventSchema.safeParse(parsed);
  if (!result.success) {
    return json({ error: z.prettifyError(result.error) }, 400);
  }
  const normalized = toNormalizedEvent(
    result.data,
    new Date(),
    clientIp(request),
  );
  const { issueId, outcome } = ingestEvent(db, found.id, normalized);
  return json({ id: normalized.eventId, issueId, outcome });
}
