import { env } from "~/platform/env";

export type Attachment = { filename: string; content: Uint8Array };

type Message = {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: Attachment[];
};

// Sign sends its own e-mails: invites, e-mail codes and the signed files.
// Production without RESEND_API_KEY sends nothing. Elsewhere the e-mail goes to the console.
export const emailReady =
  Boolean(env.RESEND_API_KEY) || env.APP_ENV !== "production";

export async function sendEmail(message: Message) {
  if (!env.RESEND_API_KEY) {
    if (env.APP_ENV === "production") return false;
    const files = (message.attachments ?? [])
      .map((item) => `${item.filename} (${item.content.byteLength} bytes)`)
      .join(", ");
    console.info(
      `\n[sign] e-mail to ${message.to}: ${message.subject}\n${message.text}${files ? `\nAttached: ${files}` : ""}\n`,
    );
    return true;
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${env.RESEND_API_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
      attachments: message.attachments?.map((item) => ({
        filename: item.filename,
        content: Buffer.from(item.content).toString("base64"),
      })),
    }),
  });
  if (!response.ok)
    throw new Error(
      `Resend answered ${response.status}: ${(await response.text()).slice(0, 300)}`,
    );
  return true;
}
