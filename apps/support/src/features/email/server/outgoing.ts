import type {
  ConversationRow,
  MessageRow,
} from "~/features/conversations/server/schema";
import type { InboxRow } from "~/features/inbox/server/schema";
import type { DbOrTx } from "~/platform/db";
import { eq } from "drizzle-orm";
import {
  escapeHtml,
  parseAddress,
  textToHtml,
} from "~/features/email/email-text";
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

function layout(paragraphs: string, footer: string) {
  return `<div style="font-family:system-ui,sans-serif;max-width:560px;color:#111">${paragraphs}<p style="margin:24px 0 0;font-size:13px;color:#666">${footer}</p></div>`;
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
  const signature = author?.name?.trim()
    ? `${author.name.trim()}, ${inbox.name}`
    : inbox.name;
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
    subject,
    text: `${reply.body}\n\n--\n${signature}\nReply to this e-mail to answer.`,
    html: layout(
      textToHtml(reply.body),
      `${escapeHtml(signature)}<br>Reply to this e-mail to answer.`,
    ),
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
  const link = `${env.BASE_URL}/inbox/${row.number}`;
  return sendEmail({
    from: fromInbox(inbox),
    to: inbox.notifyEmail,
    subject: `New question #${row.number}: ${row.subject}`,
    text: `${who} asked:\n\n${first.body}\n\nAnswer it in Soroi Support: ${link}`,
    html: layout(
      `<p style="margin:0 0 12px;color:#666">${escapeHtml(who)} asked:</p>${textToHtml(first.body)}`,
      `<a href="${escapeHtml(link)}">Answer it in Soroi Support</a>`,
    ),
  });
}
