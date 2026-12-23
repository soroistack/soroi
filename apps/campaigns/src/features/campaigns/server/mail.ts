import type { CampaignRow } from "~/features/campaigns/server/schema";
import type { OutgoingMail } from "~/features/sending/server/send-client";
import type { SenderRow } from "~/features/settings/server/schema";
import { renderEmail } from "~/features/campaigns/render-email";
import { env } from "~/platform/env";

/** The mail to one person. Without a recipient id it is a test, and its link unsubscribes nobody. */
export function campaignMail(
  row: Pick<CampaignRow, "id" | "subject" | "previewText" | "parts">,
  sender: SenderRow,
  to: string,
  recipientId?: string,
): OutgoingMail {
  const unsubscribeUrl = `${env.BASE_URL}/u/${recipientId ?? "test"}`;
  // Characters that would end the display name early.
  const name = sender.fromName.replaceAll(/[<>"\\]/g, "");
  return {
    from: `${name} <${sender.fromAddress}>`,
    to,
    replyTo: sender.replyTo,
    subject: recipientId ? row.subject : `Test: ${row.subject}`,
    ...renderEmail(row, sender, unsubscribeUrl),
    // Gmail and Yahoo show an unsubscribe button for these two. They POST to the URL (RFC 8058).
    headers: {
      "List-Unsubscribe": `<${unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
    tags: recipientId
      ? [
          { name: "campaign", value: row.id },
          { name: "recipient", value: recipientId },
        ]
      : [],
  };
}
