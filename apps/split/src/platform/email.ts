import { consoleEmail, resend } from "@soroi/auth";
import { env } from "~/platform/env";

type Message = { to: string; subject: string; text: string; html: string };

// Split sends one e-mail itself: the invite of a person added to a group by e-mail.
// Production without RESEND_API_KEY sends nothing. Elsewhere the e-mail goes to the console.
const send = env.RESEND_API_KEY
  ? resend(env.RESEND_API_KEY)
  : env.APP_ENV === "production"
    ? null
    : consoleEmail();

export const emailReady = send !== null;

export async function sendEmail(message: Message) {
  if (!send) return false;
  await send({ from: env.EMAIL_FROM, ...message });
  return true;
}
