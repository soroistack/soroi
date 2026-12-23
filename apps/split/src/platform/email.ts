import type { SoroiEmail } from "@soroi/suite/email";
import { consoleEmail, resend } from "@soroi/auth";
import { renderEmail } from "@soroi/suite/email";
import { env } from "~/platform/env";

type Message = { to: string } & Omit<SoroiEmail, "app">;

// Split sends its own e-mails: invites, requests for payment details and notices of changed details.
// Production without RESEND_API_KEY sends nothing. Elsewhere the e-mail goes to the console.
const send = env.RESEND_API_KEY
  ? resend(env.RESEND_API_KEY)
  : env.APP_ENV === "production"
    ? null
    : consoleEmail();

export const emailReady = send !== null;

export async function sendEmail({ to, ...message }: Message) {
  if (!send) return false;
  const email = renderEmail({ app: "Soroi Split", ...message });
  await send({ from: env.EMAIL_FROM, to, ...email });
  return true;
}
