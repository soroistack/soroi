import type { DbOrTx } from "~/platform/db";
import { eq } from "drizzle-orm";
import { ApprovalStepUp } from "~/features/operations/server/schema";

export async function usedApprovalReauth(db: DbOrTx, sessionId: string) {
  const [row] = await db
    .select({ usedReauthAt: ApprovalStepUp.usedReauthAt })
    .from(ApprovalStepUp)
    .where(eq(ApprovalStepUp.sessionId, sessionId));
  return row?.usedReauthAt ?? null;
}

export async function markApprovalReauthUsed(
  db: DbOrTx,
  sessionId: string,
  reauthAt: Date,
) {
  await db
    .insert(ApprovalStepUp)
    .values({ sessionId, usedReauthAt: reauthAt })
    .onConflictDoUpdate({
      target: ApprovalStepUp.sessionId,
      set: { usedReauthAt: reauthAt },
    });
}
