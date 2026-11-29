import { Resend } from "resend";
import { env } from "~/platform/env";

interface Email {
  to: string;
  subject: string;
  text: string;
}

const resend = env.RESEND_API_KEY ? new Resend(env.RESEND_API_KEY) : null;

// Without a Resend key, development prints the email so links (verification, reset) can be clicked.
// Production drops it and logs only the subject: the body can hold a sign-in link.
// Sign-in e-mails come from Soroi Account, not from Deploy.
export async function sendEmail(email: Email) {
  if (!resend) {
    if (env.APP_ENV === "production") {
      console.warn(
        `[email] not sent, RESEND_API_KEY is empty: subject="${email.subject}"`,
      );
      return;
    }
    console.info(
      `[email] to=${email.to} subject="${email.subject}"\n${email.text}`,
    );
    return;
  }
  const { error } = await resend.emails.send({
    from: env.EMAIL_FROM,
    ...email,
  });
  if (error)
    throw new Error(`Email to ${email.to} failed: ${error.message}`, {
      cause: error,
    });
}
