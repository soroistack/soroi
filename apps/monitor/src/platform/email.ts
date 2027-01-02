import type { SoroiEmail } from "@soroi/suite/email";
import { consoleEmail, resend } from "@soroi/auth";
import { renderEmail } from "@soroi/suite/email";
import { env } from "~/platform/env";

const send = env.RESEND_API_KEY
  ? resend(env.RESEND_API_KEY)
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
