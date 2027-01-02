import { checkProjectKey, keyFromRequest } from "@soroi/suite/project-keys";
import { z } from "zod/v4";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

// Every key sends from Soroi's own address. A workspace cannot prove it owns another domain yet,
// so the sender name and reply-to are the only parts it sets. The limits keep a leaked key from spamming.
const DAILY_LIMIT = 100;
const MAX_RECIPIENTS = 10;

const emailApiUrl = env.SOROI_SEND_KEY
  ? `https://send.${env.SOROI_DOMAIN}/api/emails`
  : "https://api.resend.com/emails";

const message = z
  .object({
    to: z.union([z.email(), z.array(z.email()).min(1).max(MAX_RECIPIENTS)]),
    subject: z.string().trim().min(1).max(200),
    text: z.string().max(100_000).optional(),
    html: z.string().max(200_000).optional(),
    name: z.string().trim().max(60).optional(),
    replyTo: z.email().optional(),
  })
  .refine((value) => value.text || value.html, {
    message: "Give text or html.",
  });

function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}

// "Soroi <no-reply@soroi.dev>" gives sdk@soroi.dev, so these e-mails never look like Soroi's own.
function senderAddress() {
  const own = /<([^>]+)>/.exec(env.EMAIL_FROM)?.[1] ?? env.EMAIL_FROM;
  return `sdk@${own.slice(own.lastIndexOf("@") + 1)}`;
}

// Quotes and angle brackets in a name would break the From header.
function senderName(name: string) {
  return name.replace(/["<>\\\r\n]/g, "").trim() || "Website";
}

async function reserve(workspaceId: string, keyId: string, recipients: number) {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query(
      "select pg_advisory_xact_lock(hashtextextended($1, 0))",
      [`sdk-email:${workspaceId}`],
    );
    const { rows } = await client.query<{ id: string }>(
      `insert into keys.email_sends (key_id, recipients)
       select $2, $3 where $3 + (
         select coalesce(sum(s.recipients), 0) from keys.email_sends s
         join keys.project_keys k on k.id = s.key_id
         where k.workspace_id = $1 and s.sent_at > now() - interval '1 day'
       ) <= ${DAILY_LIMIT}
       returning id`,
      [workspaceId, keyId, recipients],
    );
    await client.query("commit");
    return rows[0]?.id ?? null;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

export async function handleSdkEmail(request: Request) {
  const check = await checkProjectKey(
    (sql, params) => pool.query(sql, params),
    keyFromRequest(request),
    "email",
  );
  if (!check.ok) return json({ error: check.error }, check.status);

  const parsed = message.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return json({ error: z.prettifyError(parsed.error) }, 400);
  }
  const input = parsed.data;
  const to = Array.isArray(input.to) ? input.to : [input.to];
  const { rows } = await pool.query<{ name: string }>(
    "select name from auth.workspaces where id = $1",
    [check.key.workspaceId],
  );
  const name = senderName(input.name ?? rows[0]?.name ?? "");
  if (/soroi/i.test(name.normalize("NFKD"))) {
    return json({ error: "The sender name cannot contain Soroi." }, 400);
  }
  const reservation = await reserve(
    check.key.workspaceId,
    check.key.id,
    to.length,
  );
  if (!reservation) {
    return json(
      { error: `A workspace sends at most ${DAILY_LIMIT} e-mails a day.` },
      429,
    );
  }
  const from = `${name} <${senderAddress()}>`;
  const payload = {
    from,
    to,
    subject: input.subject,
    text: input.text,
    html: input.html,
    reply_to: input.replyTo,
  };

  let id: string;
  const key = env.SOROI_SEND_KEY || env.RESEND_API_KEY;
  if (key) {
    const response = await fetch(emailApiUrl, {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    const body = (await response.json().catch(() => null)) as {
      id?: string;
      message?: string;
    } | null;
    if (!response.ok || !body?.id) {
      console.error("[sdk email] refused", response.status, body);
      await pool.query("delete from keys.email_sends where id = $1", [
        reservation,
      ]);
      return json({ error: "The e-mail could not be sent." }, 502);
    }
    id = body.id;
  } else if (env.APP_ENV === "production") {
    return json({ error: "E-mail is not set up on this Soroi." }, 503);
  } else {
    id = `dev-${crypto.randomUUID()}`;
    console.info(
      `\n[sdk email] ${from} to ${to.join(", ")}: ${input.subject}\n${input.text ?? input.html}\n`,
    );
  }

  return json({ id });
}
