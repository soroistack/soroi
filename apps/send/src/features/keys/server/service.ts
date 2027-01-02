import { createHash, randomBytes } from "node:crypto";
import type { KeyAccess } from "~/features/keys/server/schema";
import type { Actor } from "~/platform/actor";
import type { Db, DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, isNotNull, isNull, lt, or } from "drizzle-orm";
import { cancelQueued } from "~/features/emails/server/cancel";
import { apiKey } from "~/features/keys/server/schema";
import { workspaceExists } from "~/features/members/server/members";
import { requireAdmin } from "~/platform/actor";

const PREFIX = "snd_";
const MAX_KEYS = 50;

// A key is 32 random bytes, so one fast hash is enough: nobody can guess it from the hash.
const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

export async function listKeys(db: DbOrTx, actor: Actor) {
  return db
    .select({
      id: apiKey.id,
      name: apiKey.name,
      start: apiKey.start,
      access: apiKey.access,
      createdAt: apiKey.createdAt,
      lastUsedAt: apiKey.lastUsedAt,
    })
    .from(apiKey)
    .where(
      and(eq(apiKey.workspaceId, actor.workspaceId), isNull(apiKey.revokedAt)),
    )
    .orderBy(desc(apiKey.createdAt));
}

/** Makes a key. The answer is the only place where the whole key ever appears. */
export async function createKey(
  db: DbOrTx,
  actor: Actor,
  input: { name: string; access: KeyAccess },
) {
  requireAdmin(actor);
  if ((await listKeys(db, actor)).length >= MAX_KEYS) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `A workspace has at most ${MAX_KEYS} keys. Revoke one first.`,
    });
  }
  const key = `${PREFIX}${randomBytes(32).toString("base64url")}`;
  const [row] = await db
    .insert(apiKey)
    .values({
      workspaceId: actor.workspaceId,
      name: input.name.trim(),
      access: input.access,
      hash: hashKey(key),
      start: key.slice(0, 10),
      createdBy: actor.userId,
    })
    .returning({ id: apiKey.id });
  return { id: row!.id, key };
}

/** Stops a key at once. Its e-mails that still wait are canceled, in case the key leaked. */
export async function revokeKey(db: Db, actor: Actor, id: string) {
  requireAdmin(actor);
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(apiKey)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(apiKey.id, id),
          eq(apiKey.workspaceId, actor.workspaceId),
          isNull(apiKey.revokedAt),
        ),
      )
      .returning();
    if (!row) {
      throw new TRPCError({ code: "NOT_FOUND", message: "No such key." });
    }
    await cancelQueued(tx, { keyId: row.id });
  });
}

export async function isRevoked(db: DbOrTx, id: string) {
  const [row] = await db
    .select({ id: apiKey.id })
    .from(apiKey)
    .where(and(eq(apiKey.id, id), isNotNull(apiKey.revokedAt)));
  return Boolean(row);
}

/** The active key of an Authorization header, or null. */
export async function findKey(db: DbOrTx, key: string) {
  if (!key.startsWith(PREFIX)) return null;
  const [row] = await db
    .select()
    .from(apiKey)
    .where(and(eq(apiKey.hash, hashKey(key)), isNull(apiKey.revokedAt)));
  if (!row || !(await workspaceExists(db, row.workspaceId))) return null;
  await db
    .update(apiKey)
    .set({ lastUsedAt: new Date() })
    .where(
      and(
        eq(apiKey.id, row.id),
        or(
          isNull(apiKey.lastUsedAt),
          lt(apiKey.lastUsedAt, new Date(Date.now() - 60_000)),
        ),
      ),
    );
  return row;
}
