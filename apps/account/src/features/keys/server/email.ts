import { checkProjectKey, keyFromRequest } from "@soroi/suite/project-keys";
import { z } from "zod/v4";
import { pool } from "~/platform/db";
import { env } from "~/platform/env";

// Every key sends from Soroi's own address. A workspace cannot prove it owns another domain yet,
// so the sender name and reply-to are the only parts it sets. The limits keep a leaked key from spamming.
const DAILY_LIMIT = 100;
const MAX_RECIPIENTS = 10;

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

// "Soroi <no-reply@soroi.dev>" gives no-reply@soroi.dev.
function senderAddress() {
  return /<([^>]+)>/.exec(env.EMAIL_FROM)?.[1] ?? env.EMAIL_FROM;
}

// Quotes and angle brackets in a name would break the From header.
function senderName(name: string) {
  return name.replace(/["<>\\\r\n]/g, "").trim() || "Soroi";
}

async function sentToday(keyId: string) {
  const { rows } = await pool.query<{ total: string | null }>(
    `select sum(recipients) as total from keys.email_sends
     where key_id = $1 and sent_at > now() - interval '1 day'`,
    [keyId],
  );
  return Number(rows[0]?.total ?? 0);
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
  if ((await sentToday(check.key.id)) + to.length > DAILY_LIMIT) {
    return json(
      { error: `A key sends at most ${DAILY_LIMIT} e-mails a day.` },
      429,
    );
  }

  const { rows } = await pool.query<{ name: string }>(
    "select name from auth.workspaces where id = $1",
    [check.key.workspaceId],
  );
  const from = `${senderName(input.name ?? rows[0]?.name ?? "")} <${senderAddress()}>`;
  const payload = {
    from,
    to,
    subject: input.subject,
    text: input.text,
    html: input.html,
    reply_to: input.replyTo,
  };

  let id: string;
  if (env.RESEND_API_KEY) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.RESEND_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    const body = (await response.json().catch(() => null)) as {
      id?: string;
      message?: string;
    } | null;
    if (!response.ok || !body?.id) {
      console.error("[sdk email] Resend refused", response.status, body);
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

  await pool.query(
    "insert into keys.email_sends (key_id, recipients) values ($1, $2)",
    [check.key.id, to.length],
  );
  return json({ id });
}
