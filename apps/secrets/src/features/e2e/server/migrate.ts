import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { logActivity } from "~/features/activity/server/log";
import { openFields } from "~/features/secrets/server/sealing";
import {
  item,
  itemVersion,
  project,
  projectAccess,
  secret,
  vaultKey,
  vaultKeyGrant,
} from "~/platform/schema";

type Project = typeof project.$inferSelect;

function assertServerSealed(vault: Project) {
  if (vault.kind !== "team" || vault.keyVersion !== null) {
    throw new TRPCError({
      code: "CONFLICT",
      message: "This project is already end-to-end encrypted.",
    });
  }
}

// Step 1 of a move: the server opens every secret of the project once, for the member who moves it.
// This is the last time the server reads them. The move is logged.
export async function migrationSource(
  db: DbOrTx,
  input: { vault: Project; actorId: string; ip: string | null },
) {
  assertServerSealed(input.vault);
  const rows = await db
    .select()
    .from(secret)
    .where(eq(secret.projectId, input.vault.id))
    .orderBy(asc(secret.name));
  await logActivity(db, {
    workspaceId: input.vault.workspaceId!,
    projectId: input.vault.id,
    actorId: input.actorId,
    action: "vault.migrate_start",
    label: input.vault.name,
    ip: input.ip,
  });
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    name: row.name,
    url: row.url,
    username: row.username,
    fields: openFields(input.vault, row.id, row.sealed),
  }));
}

// Step 2: the client sends every secret back as an item sealed with the new vault key.
// The server-sealed rows and the project's server key are deleted in the same transaction.
export async function completeMigration(
  db: DbOrTx,
  input: {
    vault: Project;
    actorId: string;
    ip: string | null;
    inboxPublic: string;
    inboxPrivate: string;
    grants: { userId: string; sealed: string }[];
    items: { id: string; blob: string }[];
  },
) {
  await db.transaction(async (tx) => {
    const [locked] = await tx
      .select()
      .from(project)
      .where(eq(project.id, input.vault.id))
      .for("update");
    assertServerSealed(locked!);
    const legacy = await tx
      .select()
      .from(secret)
      .where(eq(secret.projectId, input.vault.id));
    const sent = new Map(input.items.map((row) => [row.id, row.blob]));
    if (
      legacy.length !== sent.size ||
      legacy.some((row) => !sent.has(row.id))
    ) {
      throw new TRPCError({
        code: "CONFLICT",
        message: "The project changed during the move. Try again.",
      });
    }
    const members = new Set(
      (
        await tx
          .select({ userId: projectAccess.userId })
          .from(projectAccess)
          .where(
            and(
              eq(projectAccess.projectId, input.vault.id),
              isNull(projectAccess.revokedAt),
            ),
          )
      ).map((row) => row.userId),
    );
    const grants = input.grants.filter((grant) => members.has(grant.userId));
    if (!grants.some((grant) => grant.userId === input.actorId)) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Seal the vault key for yourself too.",
      });
    }

    await tx.insert(vaultKey).values({
      projectId: input.vault.id,
      keyVersion: 1,
      inboxPublic: input.inboxPublic,
      inboxPrivate: input.inboxPrivate,
      createdBy: input.actorId,
    });
    await tx.insert(vaultKeyGrant).values(
      grants.map((grant) => ({
        projectId: input.vault.id,
        keyVersion: 1,
        userId: grant.userId,
        sealed: grant.sealed,
        createdBy: input.actorId,
      })),
    );
    for (const row of legacy) {
      const blob = sent.get(row.id)!;
      // Same id and dates as the old row, so links and the rotation history stay true.
      await tx.insert(item).values({
        id: row.id,
        projectId: input.vault.id,
        version: 1,
        keyVersion: 1,
        blob,
        source: "user",
        seq: sql<number>`nextval('secrets.item_seq')`,
        createdBy: row.createdBy,
        createdAt: row.createdAt,
        updatedBy: row.updatedBy,
        updatedAt: row.updatedAt,
        valueChangedAt: row.valueChangedAt,
      });
      await tx.insert(itemVersion).values({
        itemId: row.id,
        version: 1,
        keyVersion: 1,
        blob,
        source: "user",
        deleted: false,
        valueChanged: false,
        updatedBy: input.actorId,
      });
    }
    if (legacy.length > 0) {
      await tx.delete(secret).where(
        inArray(
          secret.id,
          legacy.map((row) => row.id),
        ),
      );
    }
    await tx
      .update(project)
      .set({ keyVersion: 1, wrappedKey: null })
      .where(eq(project.id, input.vault.id));
    await logActivity(tx, {
      workspaceId: input.vault.workspaceId!,
      projectId: input.vault.id,
      actorId: input.actorId,
      action: "vault.migrate",
      label: input.vault.name,
      ip: input.ip,
    });
  });
}
