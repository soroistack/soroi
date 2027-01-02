import type { NewsletterRow } from "~/features/newsletters/server/schema";
import type { OutgoingMail } from "~/features/sending/server/send-client";
import type { SenderRow } from "~/features/settings/server/schema";
import { mailFor } from "~/features/newsletters/server/mail-html";
import { env } from "~/platform/env";

const ENDS_THE_NAME = /[<>"\\]/g;

export function newsletterMail(
  row: Pick<NewsletterRow, "id" | "subject" | "previewText" | "html">,
  sender: SenderRow,
  to: string,
  recipientId?: string,
): OutgoingMail {
  const unsubscribeUrl = `${env.BASE_URL}/u/${recipientId ?? "test"}`;
  return {
    from: `${sender.fromName.replaceAll(ENDS_THE_NAME, "")} <${sender.fromAddress}>`,
    to,
    replyTo: sender.replyTo,
    subject: recipientId ? row.subject : `Test: ${row.subject}`,
    html: mailFor(row.html, {
      previewText: row.previewText,
      postalAddress: sender.postalAddress,
      unsubscribeUrl,
    }),
    headers: {
      "List-Unsubscribe": `<${unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
    tags: recipientId
      ? [
          { name: "newsletter", value: row.id },
          { name: "recipient", value: recipientId },
        ]
      : [],
  };
}
