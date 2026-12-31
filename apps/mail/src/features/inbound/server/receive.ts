import type { SenderCheck } from "~/features/inbound/server/sender-check";
import type { Mailbox } from "~/features/mailbox/server/schema";
import { eq } from "drizzle-orm";
import { catchForwardingRequest } from "~/features/inbound/server/forwarding";
import { parseMessage } from "~/features/inbound/server/parse-mail";
import { mailbox } from "~/features/mailbox/server/schema";
import { fileMessage } from "~/features/threads/server/file-message";
import { isBlocked } from "~/features/threads/server/spam";
import { db } from "~/platform/db";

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
  await fileMessage(db, box, parsed, raw, {
    at: new Date(),
    outgoing: false,
    unread: true,
    place: (await isBlocked(db, box, parsed.head.from.address))
      ? "spam"
      : "inbox",
    senderCheck: check.result,
  });
}
