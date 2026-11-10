import { randomUUID } from "node:crypto";
import type { DbOrTx } from "~/platform/db";
import { and, eq } from "drizzle-orm";
import { PASSWORD_MIN_LENGTH } from "~/features/accounts/accounts";
import { account, user } from "~/features/accounts/server/auth-schema";
import { createPersonalWorkspace } from "~/features/workspaces/server/service";

// Sign-up is off, so this is the only way an account comes to exist.
// Creates the owner with a verified email and their workspace, or sets a new password for them.
export async function setOwnerAccount(
  db: DbOrTx,
  input: { email: string; name: string; password: string },
  hashPassword: (password: string) => Promise<string>,
) {
  if (input.password.length < PASSWORD_MIN_LENGTH) {
    return { ok: false as const, reason: "short_password" as const };
  }
  const email = input.email.trim().toLowerCase();
  const hash = await hashPassword(input.password);
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, email));
    if (existing) {
      await tx
        .update(user)
        .set({ emailVerified: true })
        .where(eq(user.id, existing.id));
      const updated = await tx
        .update(account)
        .set({ password: hash })
        .where(
          and(
            eq(account.userId, existing.id),
            eq(account.providerId, "credential"),
          ),
        )
        .returning({ id: account.id });
      if (updated.length === 0) {
        await tx.insert(account).values({
          id: randomUUID(),
          accountId: existing.id,
          providerId: "credential",
          userId: existing.id,
          password: hash,
        });
      }
      return { ok: true as const, created: false, userId: existing.id };
    }
    const id = randomUUID();
    await tx
      .insert(user)
      .values({ id, name: input.name, email, emailVerified: true });
    await tx.insert(account).values({
      id: randomUUID(),
      accountId: id,
      providerId: "credential",
      userId: id,
      password: hash,
    });
    await createPersonalWorkspace(tx, { id, name: input.name });
    return { ok: true as const, created: true, userId: id };
  });
}
