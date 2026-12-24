import { checkFeedbackKey, keyFromRequest } from "@soroi/suite/project-keys";
import { z } from "zod/v4";
import {
  feedbackKinds,
  feedbackLabels,
  feedbackTitle,
} from "~/features/feedback/feedback";
import { allowHit } from "~/features/feedback/server/rate-limit";
import { feedbackTeamId } from "~/features/feedback/server/service";
import { creatorOf } from "~/features/issues/server/sdk";
import { createIssue } from "~/features/issues/server/service";
import { publishChange } from "~/features/live/server/live-bus";
import { findByRef } from "~/features/mcp/mcp";
import {
  setUpWorkspace,
  triageStateId,
  workspaceOverview,
} from "~/features/workspaces/server/service";
import { pool } from "~/platform/db";

// Anyone can call this endpoint: the public key is in every browser bundle. Answers say only
// whether the feedback was stored, never anything about the workspace or the issue.

const MAX_BODY_BYTES = 64 * 1024;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

// Browsers send feedback from any origin.
export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, X-Soroi-Key",
  "Access-Control-Max-Age": "86400",
};

// Postgres refuses zero bytes, and in JSON also half surrogate pairs, which a cut can leave behind.
const storable = (value: string, max: number) =>
  value
    .replaceAll("\0", "")
    .slice(0, max)
    .replace(/\p{Cs}/gu, "�");

const shortText = (max: number) =>
  z
    .string()
    .transform((value) => storable(value.trim(), max) || null)
    .nullable()
    .catch(null);

// Only the kind and the message can fail. A bad extra is dropped, so the words of the user arrive.
const feedbackInput = z.object({
  kind: z.enum(feedbackKinds),
  message: z
    .string()
    .transform((value) => storable(value.trim(), MAX_BODY_BYTES))
    .pipe(z.string().trim().min(1)),
  email: z.email().max(200).nullable().catch(null),
  release: shortText(200),
  environment: shortText(60),
  tags: z
    .record(z.string(), z.unknown())
    .catch({})
    .transform((tags) =>
      Object.fromEntries(
        Object.entries(tags)
          .filter(
            (entry): entry is [string, string] =>
              /^[\w .-]{1,60}$/.test(entry[0]) && typeof entry[1] === "string",
          )
          .slice(0, 20)
          .map(([name, value]) => [name, storable(value, 200)]),
      ),
    ),
  lastEventId: z
    .string()
    .regex(/^[\da-f-]{1,64}$/i)
    .transform((value) => value.replaceAll("-", ""))
    .nullable()
    .catch(null),
});

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: CORS_HEADERS });
}

function jsonOf(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

// The last entry comes from our proxy. The sender can write the entries before it.
function clientIp(request: Request) {
  return (
    request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() ??
    "unknown"
  );
}

// The hour limit keeps one address from using up the limit of the whole project.
const allowSender = (sender: string) =>
  allowHit(`${sender} minute`, 5, MINUTE) &&
  allowHit(`${sender} hour`, 20, HOUR);

// A body can come without a length. Reading stops at the limit and returns null.
async function readBody(request: Request) {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  for (;;) {
    const part = await reader?.read();
    if (!part || part.done) break;
    size += part.value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader?.cancel();
      return null;
    }
    chunks.push(part.value);
  }
  return Buffer.concat(chunks).toString("utf8");
}

const tooLarge = () => json({ error: "The body is larger than 64 KB." }, 413);

export async function handleFeedback(request: Request) {
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES)
    return tooLarge();
  const check = await checkFeedbackKey(
    (sql, params) => pool.query(sql, params),
    keyFromRequest(request),
  );
  if (!check.ok) return json({ error: check.error }, check.status);
  const { key } = check;
  // A server with the secret key sends for many people from one address, so only the project limit counts there.
  if (
    (!key.secret && !allowSender(`${key.id} ${clientIp(request)}`)) ||
    !allowHit(key.id, 100, HOUR)
  )
    return json({ error: "Too much feedback. Try again later." }, 429);

  const body = await readBody(request);
  if (body === null) return tooLarge();
  const parsed = feedbackInput.safeParse(jsonOf(body));
  if (!parsed.success)
    return json({ error: z.prettifyError(parsed.error) }, 400);

  const { workspaceId } = key;
  await setUpWorkspace(workspaceId);
  const teamId = await feedbackTeamId(workspaceId, key.id);
  const creatorId = await creatorOf(key);
  if (!teamId || !creatorId)
    return json({ error: "This project takes no feedback." }, 403);
  const { labels } = await workspaceOverview(workspaceId);
  const label = findByRef(labels, feedbackLabels[parsed.data.kind]);
  await createIssue(
    workspaceId,
    creatorId,
    {
      teamId,
      title: feedbackTitle(parsed.data.message),
      description: "",
      stateId: await triageStateId(workspaceId),
      priority: 0,
      assigneeId: null,
      labelIds: label ? [label.id] : [],
    },
    { ...parsed.data, source: key.name },
  );
  publishChange(workspaceId);
  return json({ ok: true });
}
