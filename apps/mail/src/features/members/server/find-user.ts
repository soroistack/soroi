import type { DbOrTx } from "~/platform/db";
import { eq } from "drizzle-orm";
import { authUser } from "~/features/members/server/auth-tables";

/** For calls without a session: agents and incoming mail. Null when the account is gone. */
export async function findUser(db: DbOrTx, id: string) {
  const [row] = await db.select().from(authUser).where(eq(authUser.id, id));
  return row ?? null;
}
