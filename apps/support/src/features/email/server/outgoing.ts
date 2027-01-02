import type {
  ConversationRow,
  MessageRow,
} from "~/features/conversations/server/schema";
import type { InboxRow } from "~/features/inbox/server/schema";
import type { DbOrTx } from "~/platform/db";
import { renderEmail } from "@soroi/suite/email";
import { eq } from "drizzle-orm";
import { parseAddress } from "~/features/email/email-text";
import { sendEmail } from "~/features/email/server/mailer";
import { authUser } from "~/features/members/server/auth-tables";
import { env } from "~/platform/env";

// The sender address is the verified EMAIL_FROM. The name is the inbox's, so the customer
// sees who answers. Replies go to the conversation's own address and land in the same thread.
function fromInbox(inbox: InboxRow) {
  const { email } = parseAddress(env.EMAIL_FROM);
  return `${inbox.name.replace(/["<>]/g, "")} <${email}>`;
}

export function replyAddress(inbox: InboxRow, row: ConversationRow) {
  return `${inbox.emailName}+${row.replyKey}@${env.INBOUND_EMAIL_DOMAIN}`;
}

export async function emailReplyToCustomer(
  db: DbOrTx,
  inbox: InboxRow,
  row: ConversationRow,
  reply: MessageRow,
) {
  if (!row.customerEmail) return false;
  const [author] = reply.authorId
    ? await db
        .select({ name: authUser.name })
        .from(authUser)
        .where(eq(authUser.id, reply.authorId))
    : [];
  const signature = [...new Set([author?.name?.trim(), inbox.name.trim()])]
    .filter(Boolean)
    .join(", ");
  const subject = /^re:/i.test(row.subject)
    ? row.subject
    : `Re: ${row.subject}`;
  const threading: Record<string, string> = row.lastEmailMessageId
    ? {
        "In-Reply-To": row.lastEmailMessageId,
        References: row.lastEmailMessageId,
      }
    : {};
  return sendEmail({
    from: fromInbox(inbox),
    to: row.customerEmail,
    replyTo: replyAddress(inbox, row),
    ...renderEmail({
      app: "Soroi Support",
      subject,
      title: null,
      body: [
        { text: reply.body },
        signature,
        "Reply to this e-mail to answer.",
      ],
    }),
    headers: threading,
  });
}

export async function emailNewQuestion(
  inbox: InboxRow,
  row: ConversationRow,
  first: MessageRow,
) {
  if (!inbox.notifyEmail) return false;
  const who = row.customerName || row.customerEmail || "A visitor";
  return sendEmail({
    from: fromInbox(inbox),
    to: inbox.notifyEmail,
    ...renderEmail({
      app: "Soroi Support",
      subject: `New question #${row.number}: ${row.subject}`,
      mark: row.subject,
      body: [
        `${who} asked:`,
        { quote: first.body },
        {
          button: "Answer in Soroi Support",
          url: `${env.BASE_URL}/inbox/${row.number}`,
        },
      ],
    }),
  });
}
