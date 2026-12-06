import type { DbOrTx } from "~/platform/db";
import { and, asc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { accessibleVaults } from "~/features/e2e/server/vault-access";
import {
  e2eAccount,
  item,
  project,
  projectAccess,
  vaultKey,
  vaultKeyGrant,
} from "~/platform/schema";

// One sync step: every vault the person can open, their keys, and the items changed after each vault's cursor.
// A vault missing from `cursors` (new, or access just granted) comes in full.
export async function pullVaults(
  db: DbOrTx,
  userId: string,
  workspaceId: string | null,
  cursors: Record<string, number>,
) {
  const vaults = await accessibleVaults(db, userId, workspaceId);
  const e2eIds = vaults
    .filter((vault) => vault.project.keyVersion !== null)
    .map((vault) => vault.project.id);

  const [keys, grants, items, pending, members] =
    e2eIds.length === 0
      ? [[], [], [], [], []]
      : await Promise.all([
          db.select().from(vaultKey).where(inArray(vaultKey.projectId, e2eIds)),
          db
            .select()
            .from(vaultKeyGrant)
            .where(
              and(
                inArray(vaultKeyGrant.projectId, e2eIds),
                eq(vaultKeyGrant.userId, userId),
              ),
            ),
          db
            .select()
            .from(item)
            .where(
              or(
                ...e2eIds.map((id) =>
                  and(eq(item.projectId, id), gt(item.seq, cursors[id] ?? 0)),
                ),
              ),
            )
            .orderBy(asc(item.seq)),
          membersWithoutKey(db, e2eIds),
          db
            .select({
              projectId: projectAccess.projectId,
              userId: projectAccess.userId,
            })
            .from(projectAccess)
            .where(
              and(
                inArray(projectAccess.projectId, e2eIds),
                isNull(projectAccess.revokedAt),
              ),
            ),
        ]);

  return {
    vaults: vaults.map(({ project: vault, canEdit }) => {
      const mine = grants.filter((grant) => grant.projectId === vault.id);
      const vaultItems = items.filter((row) => row.projectId === vault.id);
      const holdsCurrentKey = mine.some(
        (grant) => grant.keyVersion === vault.keyVersion,
      );
      return {
        id: vault.id,
        kind: vault.kind,
        name: vault.name,
        canEdit,
        // Null: the project is still sealed by the server and waits for its move to end-to-end.
        keyVersion: vault.keyVersion,
        rotateDue: vault.rotateDue,
        keys: keys
          .filter((key) => key.projectId === vault.id)
          .map((key) => ({
            keyVersion: key.keyVersion,
            inboxPublic: key.inboxPublic,
            inboxPrivate: key.inboxPrivate,
            previousKey: key.previousKey,
            myGrant:
              mine.find((grant) => grant.keyVersion === key.keyVersion)
                ?.sealed ?? null,
          })),
        // Everyone with access now. A key change seals the new key for each of them.
        memberIds:
          vault.kind === "personal"
            ? [userId]
            : members
                .filter((row) => row.projectId === vault.id)
                .map((row) => row.userId),
        // People with access and vault keys of their own, but no copy of this vault's key yet.
        pendingMembers: holdsCurrentKey
          ? pending.filter(
              (row) => row.projectId === vault.id && row.userId !== userId,
            )
          : [],
        items: vaultItems.map((row) => ({
          id: row.id,
          version: row.version,
          keyVersion: row.keyVersion,
          blob: row.blob,
          source: row.source,
          createdBy: row.createdBy,
          createdAt: row.createdAt,
          updatedBy: row.updatedBy,
          updatedAt: row.updatedAt,
          deletedAt: row.deletedAt,
          valueChangedAt: row.valueChangedAt,
        })),
        cursor: vaultItems.at(-1)?.seq ?? cursors[vault.id] ?? 0,
      };
    }),
  };
}

async function membersWithoutKey(db: DbOrTx, vaultIds: string[]) {
  return db
    .select({
      projectId: projectAccess.projectId,
      userId: projectAccess.userId,
      encPublic: e2eAccount.encPublic,
      sigPublic: e2eAccount.sigPublic,
      keyBundleSig: e2eAccount.keyBundleSig,
    })
    .from(projectAccess)
    .innerJoin(project, eq(project.id, projectAccess.projectId))
    .innerJoin(e2eAccount, eq(e2eAccount.userId, projectAccess.userId))
    .leftJoin(
      vaultKeyGrant,
      and(
        eq(vaultKeyGrant.projectId, projectAccess.projectId),
        eq(vaultKeyGrant.userId, projectAccess.userId),
        eq(vaultKeyGrant.keyVersion, project.keyVersion),
      ),
    )
    .where(
      and(
        inArray(projectAccess.projectId, vaultIds),
        isNull(projectAccess.revokedAt),
        isNull(vaultKeyGrant.userId),
      ),
    );
}
