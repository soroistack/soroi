import { z } from "zod/v4";

// The only way out for e-mail: the API of Soroi Send. The idempotency key of a mail is its
// recipient id, so the same call made twice gives one e-mail.

const TIMEOUT_MS = 20_000;

export type OutgoingMail = {
  from: string;
  to: string;
  replyTo: string;
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
  tags: { name: string; value: string }[];
};

export type PostOutcome =
  // Send has the mail, now or since an earlier call.
  | { kind: "accepted" }
  // Too many e-mails. Send took nothing.
  | { kind: "wait"; seconds: number; message: string }
  // Send refuses the mail to this person.
  | { kind: "bad-mail"; message: string }
  // Send refuses the workspace: a wrong key, an unconfirmed domain, sending is paused.
  | { kind: "refused"; message: string }
  // No answer. Send may have the mail.
  | { kind: "unknown"; message: string };

const refusalSchema = z.object({ message: z.string() });

async function messageOf(response: Response) {
  const parsed = refusalSchema.safeParse(
    await response.json().catch(() => null),
  );
  return parsed.success ? parsed.data.message : `HTTP ${response.status}`;
}

export function createSendClient(options: { apiKey: string; url: string }) {
  const call = (path: string, init: RequestInit = {}) =>
    fetch(`${options.url}${path}`, {
      ...init,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: "manual",
      headers: {
        authorization: `Bearer ${options.apiKey}`,
        "content-type": "application/json",
        ...init.headers,
      },
    });

  return {
    async post(mail: OutgoingMail, key?: string): Promise<PostOutcome> {
      let response: Response;
      try {
        response = await call("/emails", {
          method: "POST",
          headers: key ? { "idempotency-key": key } : {},
          body: JSON.stringify({
            from: mail.from,
            to: mail.to,
            reply_to: mail.replyTo || undefined,
            subject: mail.subject,
            html: mail.html,
            text: mail.text,
            headers: mail.headers,
            tags: mail.tags,
            // A restart of Send must not give anybody the mail twice either.
            send_once: true,
          }),
        });
      } catch (error) {
        return {
          kind: "unknown",
          message: error instanceof Error ? error.message : String(error),
        };
      }
      const { status } = response;
      if (status === 200) return { kind: "accepted" };
      const message = await messageOf(response);
      // The key was used with another body: our mail template changed after the first call.
      if (status === 409) return { kind: "accepted" };
      if (status === 429) {
        const seconds = Number(response.headers.get("retry-after"));
        return { kind: "wait", seconds: seconds || 60, message };
      }
      if (status === 422 && message.startsWith("to"))
        return { kind: "bad-mail", message };
      if (status >= 400 && status < 500) return { kind: "refused", message };
      return { kind: "unknown", message };
    },

    /** Stops the mail of a key, also when Send never got it. False: it is on its way already. */
    async cancel(key: string) {
      const response = await call("/emails/cancel", {
        method: "POST",
        headers: { "idempotency-key": key },
      });
      if (!response.ok) throw new Error(await messageOf(response));
      return z.object({ canceled: z.boolean() }).parse(await response.json())
        .canceled;
    },

    /** Null when the key can send, read and cancel. Else what is wrong with it. */
    async problem() {
      try {
        const response = await call(
          "/emails/00000000-0000-4000-8000-000000000000",
        );
        return response.status === 404 ? null : await messageOf(response);
      } catch {
        return "Soroi Send does not answer. Try again in a minute.";
      }
    },
  };
}

export type SendClient = ReturnType<typeof createSendClient>;
