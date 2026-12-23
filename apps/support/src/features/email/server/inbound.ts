import type { Db } from "~/platform/db";
import { and, eq } from "drizzle-orm";
import { conversation, message } from "~/features/conversations/server/schema";
import { addCustomerMessage } from "~/features/conversations/server/service";
import {
  htmlToText,
  inboxAddressParts,
  parseAddress,
  stripQuotedReply,
} from "~/features/email/email-text";
import { fetchReceivedEmail } from "~/features/email/server/mailer";
import { verifyWebhook } from "~/features/email/server/webhook-signature";
import { inbox } from "~/features/inbox/server/schema";
import { db as defaultDb } from "~/platform/db";
import { env } from "~/platform/env";

export type InboundEmail = {
  from: string;
  to: string[];
  subject: string | null;
  text: string | null;
  html: string | null;
  messageId: string | null;
};

/**
 * Files one e-mail. An address with a reply key continues that conversation when the sender is
 * its customer. Anything else to an inbox address starts a new one. Returns the conversation
 * number, or null when no inbox matches or the e-mail came already.
 */
export async function receiveEmail(db: Db, mail: InboundEmail) {
  const sender = parseAddress(mail.from);
  const target = mail.to
    .map((address) => inboxAddressParts(address, env.INBOUND_EMAIL_DOMAIN))
    .find((parts) => parts !== null);
  if (!target) return null;
  const [box] = await db
    .select()
    .from(inbox)
    .where(eq(inbox.emailName, target.emailName));
  if (!box) return null;

  if (mail.messageId) {
    const [seen] = await db
      .select({ id: message.id })
      .from(message)
      .where(
        and(
          eq(message.workspaceId, box.workspaceId),
          eq(message.emailMessageId, mail.messageId),
        ),
      );
    if (seen) return null;
  }

  let conversationId: string | null = null;
  if (target.replyKey) {
    const [thread] = await db
      .select({
        id: conversation.id,
        customerEmail: conversation.customerEmail,
      })
      .from(conversation)
      .where(
        and(
          eq(conversation.inboxId, box.id),
          eq(conversation.replyKey, target.replyKey),
        ),
      );
    // The reply address could reach someone else, so only the customer continues the thread.
    if (thread && thread.customerEmail === sender.email)
      conversationId = thread.id;
  }

  const raw = mail.text?.trim() || (mail.html ? htmlToText(mail.html) : "");
  const body =
    (conversationId ? stripQuotedReply(raw) : raw.trim()) || "(empty e-mail)";
  const saved = await addCustomerMessage(db, box, {
    body,
    source: "email",
    conversationId,
    subject: mail.subject?.replace(/^(re|fwd?|vs):\s*/i, "") || null,
    customerName: sender.name,
    customerEmail: sender.email,
    emailMessageId: mail.messageId,
  });
  return saved.conversation.number;
}

// Resend posts `email.received` with the e-mail's id. The body comes from its API.
export async function handleInboundWebhook(
  request: Request,
  db: Db = defaultDb,
) {
  if (!env.RESEND_WEBHOOK_SECRET || !env.RESEND_API_KEY) {
    return new Response("E-mail in is not set up.", { status: 503 });
  }
  const body = await request.text();
  if (!verifyWebhook(env.RESEND_WEBHOOK_SECRET, request.headers, body)) {
    return new Response("Bad signature.", { status: 401 });
  }
  const event = JSON.parse(body) as {
    type?: string;
    data?: { email_id?: string };
  };
  if (event.type !== "email.received" || !event.data?.email_id) {
    return Response.json({ ignored: true });
  }
  const received = await fetchReceivedEmail(event.data.email_id);
  const headerFrom = received.headers?.from;
  const number = await receiveEmail(db, {
    // The header keeps the sender's name; the top-level field is the bare address.
    from: headerFrom || received.from,
    to: [...(received.received_for ?? []), ...received.to],
    subject: received.subject,
    text: received.text,
    html: received.html,
    messageId: received.message_id,
  });
  return Response.json({ conversation: number });
}
