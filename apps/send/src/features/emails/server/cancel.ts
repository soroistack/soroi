import type { DbOrTx } from "~/platform/db";
import { and, eq, inArray } from "drizzle-orm";
import { email, emailAttachment } from "~/features/emails/server/schema";

/** Cancels e-mails that did not go out yet. Returns their ids. */
export async function cancelQueued(
  tx: DbOrTx,
  which: { keyId: string } | { emailId: string; workspaceId: string },
) {
  const rows = await tx
    .update(email)
    .set({ status: "canceled" })
    .where(
      and(
        eq(email.status, "queued"),
        "keyId" in which
          ? eq(email.keyId, which.keyId)
          : and(
              eq(email.id, which.emailId),
              eq(email.workspaceId, which.workspaceId),
            ),
      ),
    )
    .returning({ id: email.id });
  const ids = rows.map((row) => row.id);
  if (ids.length) {
    await tx
      .delete(emailAttachment)
      .where(inArray(emailAttachment.emailId, ids));
  }
  return ids;
}
