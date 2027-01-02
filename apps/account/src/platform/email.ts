import { consoleEmail, type EmailConfig, resend } from "@soroi/auth";
import { emailTemplates } from "~/platform/email-templates";

import { createEmail } from "../../../../packages/sdk/src/email/index";

// Without a key for Soroi Send or Resend, production has no e-mail: sign-up, password reset, e-mail change and
// invites are off. Development prints the e-mails to the console instead.
export function accountEmail(env: {
  APP_ENV: string;
  BASE_URL: string;
  SOROI_DOMAIN: string;
  SOROI_SEND_KEY?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM: string;
}): EmailConfig | false {
  const shared = {
    from: env.EMAIL_FROM,
    templates: emailTemplates(env.BASE_URL),
  };
  if (env.SOROI_SEND_KEY) {
    const { send } = createEmail({
      key: env.SOROI_SEND_KEY,
      domain: env.SOROI_DOMAIN,
    });
    return {
      ...shared,
      send: async (message) => {
        await send(message);
      },
    };
  }
  if (env.RESEND_API_KEY)
    return { ...shared, send: resend(env.RESEND_API_KEY) };
  if (env.APP_ENV === "production") return false;
  return { ...shared, send: consoleEmail() };
}
