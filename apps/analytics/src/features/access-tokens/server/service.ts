import { and, desc, eq } from "drizzle-orm";
import { TOKEN_PREFIX } from "~/features/access-tokens/access-tokens";
import { accessToken } from "~/features/access-tokens/server/schema";
import { db } from "~/platform/db";
import { hashSecret, newSecret } from "~/platform/secret-token";

// Returns the plain token. It is shown once and cannot be read again.
export async function createToken(
  userId: string,
  workspaceId: string,
  name: string,
) {
  const token = newSecret(TOKEN_PREFIX);
  await db
    .insert(accessToken)
    .values({ userId, workspaceId, name, tokenHash: hashSecret(token) });
  return token;
}

// A person's tokens in the active workspace.
export function listTokens(userId: string, workspaceId: string) {
  return db
    .select({
      id: accessToken.id,
      name: accessToken.name,
      lastUsedAt: accessToken.lastUsedAt,
      createdAt: accessToken.createdAt,
    })
    .from(accessToken)
    .where(
      and(
        eq(accessToken.userId, userId),
        eq(accessToken.workspaceId, workspaceId),
      ),
    )
    .orderBy(desc(accessToken.createdAt));
}

export async function deleteToken(userId: string, id: string) {
  const rows = await db
    .delete(accessToken)
    .where(and(eq(accessToken.id, id), eq(accessToken.userId, userId)))
    .returning({ id: accessToken.id });
  return rows.length > 0;
}

// MCP calls act on the workspace the token was made in.
export async function workspaceIdByToken(token: string) {
  if (!token.startsWith(TOKEN_PREFIX)) return null;
  const [row] = await db
    .update(accessToken)
    .set({ lastUsedAt: new Date() })
    .where(eq(accessToken.tokenHash, hashSecret(token)))
    .returning({ workspaceId: accessToken.workspaceId });
  return row?.workspaceId ?? null;
}
