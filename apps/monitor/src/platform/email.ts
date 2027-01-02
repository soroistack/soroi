import type { SoroiEmail } from "@soroi/suite/email";
import { consoleEmail } from "@soroi/auth";
import { renderEmail } from "@soroi/suite/email";
import { env } from "~/platform/env";

import { createEmail } from "../../../../packages/sdk/src/email/index";

const send = env.SOROI_SEND_KEY
  ? createEmail({ key: env.SOROI_SEND_KEY, domain: env.SOROI_DOMAIN }).send
  : env.APP_ENV === "production"
    ? null
    : consoleEmail();

export const emailReady = send !== null;

export async function sendEmail(to: string, message: Omit<SoroiEmail, "app">) {
  await send?.({
    from: env.EMAIL_FROM,
    to,
    ...renderEmail({ app: "Soroi Monitor", ...message }),
  });
}
