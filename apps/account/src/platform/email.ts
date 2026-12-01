import { consoleEmail, type EmailConfig, resend } from "@soroi/auth";

// Without a Resend key, production has no e-mail: sign-up, password reset, e-mail change and
// invites are off. Development prints the e-mails to the console instead.
export function accountEmail(env: {
  APP_ENV: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM: string;
}): EmailConfig | false {
  if (env.RESEND_API_KEY)
    return { from: env.EMAIL_FROM, send: resend(env.RESEND_API_KEY) };
  if (env.APP_ENV === "production") return false;
  return { from: env.EMAIL_FROM, send: consoleEmail() };
}
