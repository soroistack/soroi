import { consoleEmail, resend } from "@soroi/auth";
import { env } from "~/platform/env";

type Message = { to: string; subject: string; text: string; html: string };

// Split sends its own e-mails: invites, requests for payment details and notices of changed details.
// Production without RESEND_API_KEY sends nothing. Elsewhere the e-mail goes to the console.
const send = env.RESEND_API_KEY
  ? resend(env.RESEND_API_KEY)
  : env.APP_ENV === "production"
    ? null
    : consoleEmail();

export const emailReady = send !== null;

export const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export async function sendEmail(message: Message) {
  if (!send) return false;
  await send({ from: env.EMAIL_FROM, ...message });
  return true;
}
