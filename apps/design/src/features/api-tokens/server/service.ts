import { createHash, randomBytes } from "node:crypto";
import type { DbOrTx } from "~/platform/db";
import { and, desc, eq, isNull } from "drizzle-orm";
import { apiToken } from "~/features/api-tokens/server/schema";
import { authUser as user } from "~/platform/auth-tables";

const TOKEN_PREFIX = "kata_";

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

// Returns the plain token once. Only its hash is stored.
export async function createApiToken(
  db: DbOrTx,
  input: {
    userId: string;
    workspaceId: string;
    name: string;
    canWrite: boolean;
  },
) {
  const token = `${TOKEN_PREFIX}${randomBytes(24).toString("base64url")}`;
  const [row] = await db
    .insert(apiToken)
    .values({
      userId: input.userId,
      workspaceId: input.workspaceId,
      name: input.name,
      canWrite: input.canWrite,
      tokenHash: hashToken(token),
      prefix: token.slice(0, TOKEN_PREFIX.length + 6),
    })
    .returning({ id: apiToken.id });
  if (!row) throw new Error("Token insert returned nothing");
  return { id: row.id, token };
}

export async function listApiTokens(
  db: DbOrTx,
  userId: string,
  workspaceId: string,
) {
  return db
    .select({
      id: apiToken.id,
      name: apiToken.name,
      prefix: apiToken.prefix,
      canWrite: apiToken.canWrite,
      createdAt: apiToken.createdAt,
      lastUsedAt: apiToken.lastUsedAt,
    })
    .from(apiToken)
    .where(
      and(
        eq(apiToken.userId, userId),
        eq(apiToken.workspaceId, workspaceId),
        isNull(apiToken.revokedAt),
      ),
    )
    .orderBy(desc(apiToken.createdAt));
}

export async function revokeApiToken(
  db: DbOrTx,
  userId: string,
  tokenId: string,
) {
  await db
    .update(apiToken)
    .set({ revokedAt: new Date() })
    .where(and(eq(apiToken.id, tokenId), eq(apiToken.userId, userId)));
}

export type TokenActor = NonNullable<
  Awaited<ReturnType<typeof authenticateToken>>
>;

// Reads "Authorization: Bearer kata_…". Returns null for a missing, unknown or revoked token.
export async function authenticateToken(db: DbOrTx, headers: Headers) {
  const header = headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  const token = match?.[1];
  if (!token?.startsWith(TOKEN_PREFIX)) return null;
  const [row] = await db
    .select({
      id: apiToken.id,
      name: apiToken.name,
      canWrite: apiToken.canWrite,
      userId: apiToken.userId,
      workspaceId: apiToken.workspaceId,
      userName: user.name,
      lastUsedAt: apiToken.lastUsedAt,
    })
    .from(apiToken)
    .innerJoin(user, eq(user.id, apiToken.userId))
    .where(
      and(eq(apiToken.tokenHash, hashToken(token)), isNull(apiToken.revokedAt)),
    );
  if (!row) return null;
  // At most one write a minute per token, so a busy agent does not write on every call.
  const now = Date.now();
  if (!row.lastUsedAt || now - row.lastUsedAt.getTime() > 60_000) {
    await db
      .update(apiToken)
      .set({ lastUsedAt: new Date(now) })
      .where(eq(apiToken.id, row.id));
  }
  return row;
}
