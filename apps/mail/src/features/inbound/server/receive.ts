import type { SenderCheck } from "~/features/inbound/server/sender-check";
import type { Mailbox } from "~/features/mailbox/server/schema";
import { eq } from "drizzle-orm";
import { catchForwardingRequest } from "~/features/inbound/server/forwarding";
import { parseMessage } from "~/features/inbound/server/parse-mail";
import { mailbox } from "~/features/mailbox/server/schema";
import { fileMessage } from "~/features/threads/server/file-message";
import { db } from "~/platform/db";

/**
 * Files one raw message that came for a mailbox. Every way in ends here: our SMTP receiver now,
 * and Amazon SES if it ever takes that place.
 */
export async function receiveMessage(
  box: Mailbox,
  raw: Buffer,
  check: SenderCheck,
) {
  const parsed = await parseMessage(raw);
  await db
    .update(mailbox)
    .set({ lastInboundAt: new Date() })
    .where(eq(mailbox.id, box.id));
  if (await catchForwardingRequest(db, box, parsed, check)) return;
  // The time of arrival, not the Date header, which the sender can set to any day.
  await fileMessage(db, box, parsed, raw, {
    at: new Date(),
    outgoing: false,
    unread: true,
    place: "inbox",
    senderCheck: check.result,
  });
}
