import { env } from "~/platform/env";

export type OutgoingEmail = {
  from: string;
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
  headers?: Record<string, string>;
};

// Tests read the e-mails here instead of sending them.
export const testOutbox: OutgoingEmail[] = [];

const SEND_EMAILS_URL = `https://send.${env.SOROI_DOMAIN}/api/emails`;
const RESEND_EMAILS_URL = "https://api.resend.com/emails";

const key = env.SOROI_SEND_KEY || env.RESEND_API_KEY;
const emailApiUrl = env.SOROI_SEND_KEY ? SEND_EMAILS_URL : RESEND_EMAILS_URL;

function receivingSetup() {
  if (env.SOROI_SEND_WEBHOOK_SECRET && env.SOROI_SEND_KEY)
    return {
      secret: env.SOROI_SEND_WEBHOOK_SECRET,
      key: env.SOROI_SEND_KEY,
      url: SEND_EMAILS_URL,
    };
  if (env.RESEND_WEBHOOK_SECRET && env.RESEND_API_KEY)
    return {
      secret: env.RESEND_WEBHOOK_SECRET,
      key: env.RESEND_API_KEY,
      url: RESEND_EMAILS_URL,
    };
  return null;
}

export const receiving = receivingSetup();

const mode = key
  ? "send"
  : env.APP_ENV === "test"
    ? "test"
    : env.APP_ENV === "production"
      ? "off"
      : "console";

export const emailReady = mode !== "off";

/** Sends one e-mail. Returns false when e-mail is off. Throws when Soroi Send or Resend refuses it. */
export async function sendEmail(mail: OutgoingEmail) {
  if (mode === "off") return false;
  if (mode === "test") {
    testOutbox.push(mail);
    return true;
  }
  if (mode === "console") {
    console.info(
      `\n[support] e-mail to ${mail.to} (reply to ${mail.replyTo ?? "-"}): ${mail.subject}\n${mail.text}\n`,
    );
    return true;
  }
  const response = await fetch(emailApiUrl, {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from: mail.from,
      to: [mail.to],
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
      reply_to: mail.replyTo,
      headers: mail.headers,
    }),
  });
  if (!response.ok) {
    throw new Error(
      `${new URL(emailApiUrl).host} answered ${response.status}: ${await response.text()}`,
    );
  }
  return true;
}

export type ReceivedEmail = {
  from: string;
  to: string[];
  // The envelope recipients. A forwarded e-mail keeps the original To header.
  received_for?: string[] | null;
  subject: string | null;
  text: string | null;
  html: string | null;
  message_id: string | null;
  headers?: Record<string, string> | null;
};

// The webhook holds only metadata, so the body comes from the API.
export async function fetchReceivedEmail(
  from: { url: string; key: string },
  emailId: string,
) {
  const response = await fetch(
    `${from.url}/receiving/${encodeURIComponent(emailId)}`,
    { headers: { authorization: `Bearer ${from.key}` } },
  );
  if (!response.ok) {
    throw new Error(
      `${new URL(from.url).host} answered ${response.status} for e-mail ${emailId}: ${await response.text()}`,
    );
  }
  return (await response.json()) as ReceivedEmail;
}
