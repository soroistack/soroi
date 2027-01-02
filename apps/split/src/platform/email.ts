import type { SoroiEmail } from "@soroi/suite/email";
import { consoleEmail } from "@soroi/auth";
import { renderEmail } from "@soroi/suite/email";
import { env } from "~/platform/env";

import { createEmail } from "../../../../packages/sdk/src/email/index";

type Message = { to: string } & Omit<SoroiEmail, "app">;

// Split sends its own e-mails: invites, requests for payment details and notices of changed details.
// Production without SOROI_SEND_KEY sends nothing. Elsewhere the e-mail goes to the console.
const send = env.SOROI_SEND_KEY
  ? createEmail({ key: env.SOROI_SEND_KEY, domain: env.SOROI_DOMAIN }).send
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
