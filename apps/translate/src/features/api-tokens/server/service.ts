import { createHash, randomBytes } from "node:crypto";
import type { DbOrTx } from "~/platform/db";
import { and, desc, eq, isNull } from "drizzle-orm";
import { user } from "~/features/accounts/server/auth-schema";
import { apiToken } from "~/features/api-tokens/server/schema";
import { project } from "~/features/projects/server/schema";

const TOKEN_PREFIX = "cdk_";

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

// Returns the plain token once. Only its hash is stored.
export async function createApiToken(
  db: DbOrTx,
  input: { projectId: string; name: string; canWrite: boolean; userId: string },
) {
  const token = `${TOKEN_PREFIX}${randomBytes(24).toString("base64url")}`;
  const [row] = await db
    .insert(apiToken)
    .values({
      projectId: input.projectId,
      name: input.name,
      canWrite: input.canWrite,
      tokenHash: hashToken(token),
      prefix: token.slice(0, TOKEN_PREFIX.length + 6),
      createdById: input.userId,
    })
    .returning({ id: apiToken.id });
  if (!row) throw new Error("Token insert returned nothing");
  return { id: row.id, token };
}

export async function listApiTokens(db: DbOrTx, projectId: string) {
  return db
    .select({
      id: apiToken.id,
      name: apiToken.name,
      prefix: apiToken.prefix,
      canWrite: apiToken.canWrite,
      createdAt: apiToken.createdAt,
      lastUsedAt: apiToken.lastUsedAt,
      createdBy: user.name,
    })
    .from(apiToken)
    .innerJoin(user, eq(user.id, apiToken.createdById))
    .where(and(eq(apiToken.projectId, projectId), isNull(apiToken.revokedAt)))
    .orderBy(desc(apiToken.createdAt));
}

export async function revokeApiToken(
  db: DbOrTx,
  projectId: string,
  tokenId: string,
) {
  await db
    .update(apiToken)
    .set({ revokedAt: new Date() })
    .where(and(eq(apiToken.id, tokenId), eq(apiToken.projectId, projectId)));
}

export type TokenActor = NonNullable<
  Awaited<ReturnType<typeof authenticateToken>>
>;

// Reads "Authorization: Bearer cdk_…". Returns null for a missing, unknown or revoked token.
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
      userId: apiToken.createdById,
      projectId: apiToken.projectId,
      projectSlug: project.slug,
      lastUsedAt: apiToken.lastUsedAt,
    })
    .from(apiToken)
    .innerJoin(project, eq(project.id, apiToken.projectId))
    .where(
      and(eq(apiToken.tokenHash, hashToken(token)), isNull(apiToken.revokedAt)),
    );
  if (!row) return null;
  // At most one write a minute per token, so busy CI runs do not write on every request.
  const now = Date.now();
  if (!row.lastUsedAt || now - row.lastUsedAt.getTime() > 60_000) {
    await db
      .update(apiToken)
      .set({ lastUsedAt: new Date(now) })
      .where(eq(apiToken.id, row.id));
  }
  return row;
}
