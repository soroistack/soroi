import { and, desc, eq } from "drizzle-orm";
import { TOKEN_PREFIX } from "~/features/access-tokens/access-tokens";
import { accessTokens } from "~/features/access-tokens/server/schema";
import { credentialUser } from "~/features/accounts/server/service";
import { queueAccessNotice } from "~/features/accounts/server/soroi";
import { db } from "~/platform/db";
import { hashSecret, newSecret } from "~/platform/secret-token";

type Created = { ok: true; token: string } | { ok: false; message: string };

// Returns the plain token. It is shown once and cannot be read again.
export async function createToken(
  userId: string,
  rawName: string,
): Promise<Created> {
  const name = rawName.trim();
  if (!name || name.length > 80) {
    return { ok: false, message: "Give the token a name, up to 80 characters" };
  }
  const token = newSecret(TOKEN_PREFIX);
  await db
    .insert(accessTokens)
    .values({ userId, name, tokenHash: hashSecret(token) });
  await queueAccessNotice(userId, "git_token", name);
  return { ok: true, token };
}

export async function listTokens(userId: string) {
  return db
    .select({
      id: accessTokens.id,
      name: accessTokens.name,
      lastUsedAt: accessTokens.lastUsedAt,
      createdAt: accessTokens.createdAt,
    })
    .from(accessTokens)
    .where(eq(accessTokens.userId, userId))
    .orderBy(desc(accessTokens.createdAt), desc(accessTokens.id));
}

export async function deleteToken(userId: string, id: number) {
  await db
    .delete(accessTokens)
    .where(and(eq(accessTokens.id, id), eq(accessTokens.userId, userId)));
}

export async function userByToken(token: string) {
  if (!token.startsWith(TOKEN_PREFIX)) return null;
  const [row] = await db
    .select({ id: accessTokens.id, userId: accessTokens.userId })
    .from(accessTokens)
    .where(eq(accessTokens.tokenHash, hashSecret(token)))
    .limit(1);
  if (!row) return null;
  await db
    .update(accessTokens)
    .set({ lastUsedAt: new Date() })
    .where(eq(accessTokens.id, row.id));
  return credentialUser(row.userId);
}
