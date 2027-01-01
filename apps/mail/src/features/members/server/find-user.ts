import type { DbOrTx } from "~/platform/db";
import { eq } from "drizzle-orm";
import { authUser } from "~/features/members/server/auth-tables";

export async function findUser(db: DbOrTx, id: string) {
  const [row] = await db.select().from(authUser).where(eq(authUser.id, id));
  return row ?? null;
}
