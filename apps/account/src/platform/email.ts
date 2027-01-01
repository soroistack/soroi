import { consoleEmail, type EmailConfig, resend } from "@soroi/auth";
import { emailTemplates } from "~/platform/email-templates";

// Without a Resend key, production has no e-mail: sign-up, password reset, e-mail change and
// invites are off. Development prints the e-mails to the console instead.
export function accountEmail(env: {
  APP_ENV: string;
  BASE_URL: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM: string;
}): EmailConfig | false {
  const shared = {
    from: env.EMAIL_FROM,
    templates: emailTemplates(env.BASE_URL),
  };
  if (env.RESEND_API_KEY)
    return { ...shared, send: resend(env.RESEND_API_KEY) };
  if (env.APP_ENV === "production") return false;
  return { ...shared, send: consoleEmail() };
}
