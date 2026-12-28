import type { SoroiEmail } from "@soroi/suite/email";
import { consoleEmail, resend } from "@soroi/auth";
import { renderEmail } from "@soroi/suite/email";
import { env } from "~/platform/env";

type Message = { to: string } & Omit<SoroiEmail, "app">;

// Notes sends its own e-mails: page invites.
// Production without RESEND_API_KEY sends nothing. Elsewhere the e-mail goes to the console.
const send = env.RESEND_API_KEY
  ? resend(env.RESEND_API_KEY)
  : env.APP_ENV === "production"
    ? null
    : consoleEmail();

export async function sendEmail({ to, ...message }: Message) {
  if (!send) return false;
  const email = renderEmail({ app: "Soroi Notes", ...message });
  await send({ from: env.EMAIL_FROM, to, ...email });
  return true;
}
