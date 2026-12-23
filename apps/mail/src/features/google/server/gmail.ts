import { randomUUID } from "node:crypto";
import type { Mailbox } from "~/features/mailbox/server/schema";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { googleUrl } from "~/features/google/server/hosts";
import { mailbox } from "~/features/mailbox/server/schema";
import { googleOf } from "~/features/mailbox/server/service";
import { db } from "~/platform/db";
import { env } from "~/platform/env";

// users.messages.send of the Gmail API, as a multipart upload:
// https://developers.google.com/workspace/gmail/api/guides/uploads
const SEND_URL =
  "https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=multipart";
const TIMEOUT = 60_000;

const accessTokens = new Map<string, { token: string; until: number }>();

export const forgetAccessToken = (box: Mailbox) => accessTokens.delete(box.id);

const problem = (message: string) =>
  new TRPCError({ code: "PRECONDITION_FAILED", message });

const UNKNOWN =
  "Google did not answer, so it is not clear if the mail went out. Look in Sent in Gmail before you send it again.";

async function accessToken(box: Mailbox) {
  const cached = accessTokens.get(box.id);
  if (cached && cached.until > Date.now()) return cached.token;
  const account = googleOf(box);
  if (!account || box.googleLostAt)
    throw problem("Connect Gmail in Settings first. Mail is sent through it.");
  const response = await fetch(
    googleUrl("https://oauth2.googleapis.com/token"),
    {
      method: "POST",
      body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID ?? "",
        client_secret: env.GOOGLE_CLIENT_SECRET ?? "",
        refresh_token: account.refreshToken,
        grant_type: "refresh_token",
      }),
      signal: AbortSignal.timeout(TIMEOUT),
    },
  ).catch(() => null);
  const answer = (await response?.json().catch(() => null)) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
  } | null;
  if (answer?.error === "invalid_grant") {
    await db
      .update(mailbox)
      .set({ googleLostAt: new Date() })
      .where(eq(mailbox.id, box.id));
    throw problem(
      "Google no longer lets Soroi Mail send for you. Connect Gmail again in Settings.",
    );
  }
  if (!response?.ok || !answer?.access_token)
    throw problem(
      "Google does not answer now. The mail was not sent. Try again.",
    );
  accessTokens.set(box.id, {
    token: answer.access_token,
    until: Date.now() + ((answer.expires_in ?? 3600) - 60) * 1000,
  });
  return answer.access_token;
}

function multipart(raw: Buffer, threadId: string | null) {
  const boundary = `soroi_${randomUUID()}`;
  const body = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(threadId ? { threadId } : {})}\r\n--${boundary}\r\nContent-Type: message/rfc822\r\n\r\n`,
    ),
    raw,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
  return { body, type: `multipart/related; boundary=${boundary}` };
}

/** Sends one message as the Gmail user. Never tries twice when the first try may have worked. */
export async function sendThroughGmail(
  box: Mailbox,
  raw: Buffer,
  threadId: string | null,
): Promise<{ id: string; threadId: string }> {
  const { body, type } = multipart(raw, threadId);
  const call = async () =>
    fetch(googleUrl(SEND_URL), {
      method: "POST",
      headers: {
        authorization: `Bearer ${await accessToken(box)}`,
        "content-type": type,
      },
      body,
      signal: AbortSignal.timeout(TIMEOUT),
    }).catch(() => {
      throw problem(UNKNOWN);
    });
  let response = await call();
  if (response.status === 401) {
    forgetAccessToken(box);
    response = await call();
  }
  if (response.ok)
    return (await response.json()) as { id: string; threadId: string };
  // The thread is gone from Gmail, so the mail starts a new one there. Here it stays in its thread.
  if (response.status === 404 && threadId)
    return sendThroughGmail(box, raw, null);
  const answer = (await response.json().catch(() => null)) as {
    error?: { message?: string };
  } | null;
  console.error(`Gmail refused a message: ${response.status}`);
  if (response.status >= 500) throw problem(UNKNOWN);
  if (response.status === 429 || response.status === 403)
    throw problem(
      "Gmail does not take more mail from you right now. The mail was not sent. Try again later.",
    );
  throw problem(
    `Gmail did not take the mail: ${answer?.error?.message ?? response.status}`,
  );
}
