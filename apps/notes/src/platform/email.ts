import type { SoroiEmail } from "@soroi/suite/email";
import { consoleEmail } from "@soroi/auth";
import { renderEmail } from "@soroi/suite/email";
import { env } from "~/platform/env";

import { createEmail } from "../../../../packages/sdk/src/email/index";

type Message = { to: string } & Omit<SoroiEmail, "app">;

// Notes sends its own e-mails: page invites.
// Production without SOROI_SEND_KEY sends nothing. Elsewhere the e-mail goes to the console.
const send = env.SOROI_SEND_KEY
  ? createEmail({ key: env.SOROI_SEND_KEY, domain: env.SOROI_DOMAIN }).send
  : env.APP_ENV === "production"
    ? null
    : consoleEmail();

export async function sendEmail({ to, ...message }: Message) {
  if (!send) return false;
  const email = renderEmail({ app: "Soroi Notes", ...message });
  await send({ from: env.EMAIL_FROM, to, ...email });
  return true;
}
