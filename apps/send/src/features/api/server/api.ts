import { createHash } from "node:crypto";
import type { ApiKeyRow } from "~/features/keys/server/schema";
import type { Db } from "~/platform/db";
import { z } from "zod/v4";
import { apiError, isApiError } from "~/features/api/server/api-error";
import { acceptEmails, cancelByKey } from "~/features/emails/server/accept";
import { cancelQueued } from "~/features/emails/server/cancel";
import { emailInputSchema } from "~/features/emails/server/email-input";
import { findEmail, messageIdOf } from "~/features/emails/server/service";
import { findKey } from "~/features/keys/server/service";
import {
  findReceived,
  readAttachments,
} from "~/features/received/server/service";
import { ses, sesReady } from "~/features/ses/server/ses";
import { db as defaultDb } from "~/platform/db";
import { readBody } from "~/platform/read-body";

// The public API at /api/emails. Paths, bodies and answers follow Resend's, so its SDK works
// with RESEND_BASE_URL=https://send.soroi.dev/api. There are no CORS headers: keys stay on servers.

// 15 MB of attachments in base64, and the text around them.
const MAX_BODY_BYTES = 24 * 1024 * 1024;
const MAX_BATCH = 100;

async function readJson(request: Request) {
  const text = await readBody(request, MAX_BODY_BYTES);
  if (text === null)
    throw apiError(413, "validation_error", "The request is too large.");
  try {
    return { text, json: JSON.parse(text) as unknown };
  } catch {
    throw apiError(400, "validation_error", "The body is not JSON.");
  }
}

function parse<T>(schema: z.ZodType<T>, value: unknown) {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issue = result.error.issues[0]!;
  const path = issue.path.join(".");
  throw apiError(
    422,
    "validation_error",
    path ? `${path}: ${issue.message}` : issue.message,
  );
}

function repeatOf(request: Request, body: string) {
  const key = request.headers.get("idempotency-key");
  if (key === null) return undefined;
  if (!key || key.length > 256) {
    throw apiError(
      400,
      "invalid_idempotency_key",
      "An idempotency key has 1 to 256 characters.",
    );
  }
  return { key, bodyHash: createHash("sha256").update(body).digest("hex") };
}

async function authorize(request: Request, db: Db) {
  const header = request.headers.get("authorization");
  const token = /^Bearer\s+(\S+)$/i.exec(header ?? "")?.[1];
  if (!token) {
    throw apiError(
      401,
      "missing_api_key",
      "Send the API key in the Authorization header: Bearer snd_...",
    );
  }
  const key = await findKey(db, token);
  if (!key) throw apiError(401, "validation_error", "API key is invalid");
  return key;
}

async function answer(
  request: Request,
  access: "send" | "full",
  run: (key: ApiKeyRow, db: Db) => Promise<unknown>,
  db: Db,
) {
  try {
    const key = await authorize(request, db);
    if (access === "full" && key.access !== "full") {
      throw apiError(
        401,
        "restricted_api_key",
        "This API key can only send e-mails.",
      );
    }
    return Response.json(await run(key, db));
  } catch (error) {
    if (isApiError(error)) {
      return Response.json(error.apiRefusal, {
        status: error.apiRefusal.statusCode,
        headers: error.retryAfterSeconds
          ? { "retry-after": String(error.retryAfterSeconds) }
          : {},
      });
    }
    console.error("The send API failed", error);
    return Response.json(
      {
        statusCode: 500,
        name: "application_error",
        message: "Something went wrong. Try again.",
      },
      { status: 500 },
    );
  }
}

function requireSes() {
  if (!sesReady) {
    throw apiError(
      503,
      "service_unavailable",
      "Sending is not set up on this server.",
    );
  }
}

/** POST /api/emails */
export function handleSend(request: Request, db: Db = defaultDb) {
  return answer(
    request,
    "send",
    async (key) => {
      requireSes();
      const body = await readJson(request);
      const [id] = await acceptEmails(
        db,
        { workspaceId: key.workspaceId, keyId: key.id },
        [parse(emailInputSchema, body.json)],
        repeatOf(request, body.text),
      );
      return { id };
    },
    db,
  );
}

const batchSchema = z
  .array(emailInputSchema)
  .min(1)
  .max(MAX_BATCH)
  .refine((items) => !items.some((item) => item.attachments?.length), {
    message: "A batch cannot have attachments.",
  });

/** POST /api/emails/batch: 1 to 100 e-mails, all or none. */
export function handleBatch(request: Request, db: Db = defaultDb) {
  return answer(
    request,
    "send",
    async (key) => {
      requireSes();
      const body = await readJson(request);
      const ids = await acceptEmails(
        db,
        { workspaceId: key.workspaceId, keyId: key.id },
        parse(batchSchema, body.json),
        repeatOf(request, body.text),
      );
      return { data: ids.map((id) => ({ id })) };
    },
    db,
  );
}

const notFound = () => apiError(404, "not_found", "Email not found");

/** GET /api/emails/<id> */
export function handleGet(request: Request, id: string, db: Db = defaultDb) {
  return answer(
    request,
    "full",
    async (key) => {
      const row = z.uuid().safeParse(id).success
        ? await findEmail(db, key.workspaceId, id)
        : null;
      if (!row) throw notFound();
      return {
        object: "email",
        id: row.id,
        message_id: messageIdOf(row),
        from: row.fromHeader,
        to: row.to,
        cc: row.cc,
        bcc: row.bcc,
        reply_to: row.replyTo,
        subject: row.subject,
        html: row.html,
        text: row.text,
        tags: row.tags,
        created_at: row.createdAt,
        scheduled_at: row.scheduledAt,
        last_event:
          row.status === "queued" && row.scheduledAt ? "scheduled" : row.status,
      };
    },
    db,
  );
}

export function handleCancelByKey(request: Request, db: Db = defaultDb) {
  return answer(
    request,
    "full",
    async (key) => {
      const repeat = repeatOf(request, "");
      if (!repeat) {
        throw apiError(
          400,
          "invalid_idempotency_key",
          "Give the Idempotency-Key of the send.",
        );
      }
      return cancelByKey(db, key.workspaceId, repeat.key);
    },
    db,
  );
}

/** GET /api/emails/receiving/<id> */
export function handleGetReceived(
  request: Request,
  id: string,
  db: Db = defaultDb,
) {
  return answer(
    request,
    "full",
    async (key) => {
      const row = z.uuid().safeParse(id).success
        ? await findReceived(db, key.workspaceId, id)
        : null;
      if (!row) throw notFound();
      return {
        object: "email",
        id: row.id,
        message_id: row.messageId,
        from: row.fromHeader,
        to: row.to,
        received_for: row.receivedFor,
        subject: row.subject,
        html: row.html,
        text: row.text,
        created_at: row.createdAt,
      };
    },
    db,
  );
}

export function handleGetReceivedAttachments(
  request: Request,
  id: string,
  db: Db = defaultDb,
  readRaw = ses.readReceived,
) {
  return answer(
    request,
    "full",
    async (key) => {
      const row = z.uuid().safeParse(id).success
        ? await findReceived(db, key.workspaceId, id)
        : null;
      if (!row) throw notFound();
      const attachments = await readAttachments(row, readRaw);
      return {
        object: "list",
        data: attachments.map((file) => ({
          filename: file.filename,
          content_type: file.contentType,
          size: file.size,
          inline: file.inline,
          content: file.content.toString("base64"),
        })),
      };
    },
    db,
  );
}

/** POST /api/emails/<id>/cancel */
export function handleCancel(request: Request, id: string, db: Db = defaultDb) {
  return answer(
    request,
    "full",
    async (key) => {
      if (!z.uuid().safeParse(id).success) throw notFound();
      if (!(await findEmail(db, key.workspaceId, id))) throw notFound();
      const canceled = await cancelQueued(db, {
        emailId: id,
        workspaceId: key.workspaceId,
      });
      if (!canceled.length) {
        throw apiError(
          422,
          "validation_error",
          "The e-mail is on its way already.",
        );
      }
      return { object: "email", id };
    },
    db,
  );
}
