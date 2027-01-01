import type { SoroiEmail } from "@soroi/suite/email";
import { renderEmail } from "@soroi/suite/email";
import { Resend } from "resend";
import { env } from "~/platform/env";

export type DeployEmail = Omit<SoroiEmail, "app">;

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

// Without a Resend key, development prints the email so links (verification, reset) can be clicked.
// Production does not start without the key.
// Sign-in e-mails come from Soroi Account, not from Deploy.
export async function sendEmail({
  to,
  ...content
}: DeployEmail & { to: string }) {
  const email = renderEmail({ app: "Soroi Deploy", ...content });
  if (!resend) {
    console.info(`[email] to=${to} subject="${email.subject}"\n${email.text}`);
    return;
  }
  const { error } = await resend.emails.send({
    from: env.EMAIL_FROM,
    to,
    ...email,
  });
  if (error)
    throw new Error(`Email to ${to} failed: ${error.message}`, {
      cause: error,
    });
}
