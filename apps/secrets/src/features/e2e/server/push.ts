import type { DbOrTx } from "~/platform/db";
import { eq, sql } from "drizzle-orm";
import {
  logActivity,
  type ActivityEntry,
} from "~/features/activity/server/log";
import { accessibleVaults } from "~/features/e2e/server/vault-access";
import { item, itemVersion } from "~/platform/schema";

export interface PushedItem {
  id: string;
  vaultId: string;
  // 0 for a new item.
  baseVersion: number;
  keyVersion: number;
  blob: string;
  valueChanged: boolean;
  deleted: boolean;
}

export type PushResult =
  | { id: string; status: "accepted"; version: number }
  | { id: string; status: "conflict" | "rejected"; reason: string };

// Writes each item only on top of the version the client saw. Anything else is a conflict:
// the client pulls, merges, and pushes again. Old versions stay in item_version.
export async function pushItems(
  db: DbOrTx,
  input: {
    userId: string;
    workspaceId: string | null;
    ip: string | null;
    source?: string;
    items: PushedItem[];
  },
) {
  const vaults = new Map(
    (await accessibleVaults(db, input.userId, input.workspaceId)).map(
      (vault) => [vault.project.id, vault],
    ),
  );
  const source = input.source ?? "user";
  const results: PushResult[] = [];
  const log: ActivityEntry[] = [];

  for (const pushed of input.items) {
    const vault = vaults.get(pushed.vaultId);
    const reject = (reason: string) =>
      results.push({ id: pushed.id, status: "rejected", reason });
    if (!vault) {
      reject("No access to this vault.");
      continue;
    }
    if (!vault.canEdit) {
      reject("You can read this vault, but not change it.");
      continue;
    }
    if (vault.project.rotateDue) {
      reject("The vault needs a new key first.");
      continue;
    }
    if (pushed.keyVersion !== vault.project.keyVersion) {
      results.push({
        id: pushed.id,
        status: "conflict",
        reason: "The vault key changed.",
      });
      continue;
    }

    const outcome = await db.transaction(async (tx) => {
      const now = new Date();
      const [current] = await tx
        .select()
        .from(item)
        .where(eq(item.id, pushed.id))
        .for("update");
      if (current && current.projectId !== pushed.vaultId) {
        return { status: "rejected" as const, reason: "Wrong vault." };
      }
      if ((current?.version ?? 0) !== pushed.baseVersion) {
        return {
          status: "conflict" as const,
          reason: "The item changed on another device.",
        };
      }
      const version = pushed.baseVersion + 1;
      const fields = {
        version,
        keyVersion: pushed.keyVersion,
        blob: pushed.blob,
        source,
        seq: sql<number>`nextval('secrets.item_seq')`,
        updatedBy: input.userId,
        updatedAt: now,
        deletedAt: pushed.deleted ? (current?.deletedAt ?? now) : null,
        ...(pushed.valueChanged ? { valueChangedAt: now } : {}),
      };
      if (current) {
        await tx.update(item).set(fields).where(eq(item.id, pushed.id));
      } else {
        const inserted = await tx
          .insert(item)
          .values({
            id: pushed.id,
            projectId: pushed.vaultId,
            createdBy: input.userId,
            createdAt: now,
            ...fields,
          })
          .onConflictDoNothing()
          .returning({ id: item.id });
        if (inserted.length === 0) {
          return {
            status: "conflict" as const,
            reason: "The item changed on another device.",
          };
        }
      }
      await tx.insert(itemVersion).values({
        itemId: pushed.id,
        version,
        keyVersion: pushed.keyVersion,
        blob: pushed.blob,
        source,
        deleted: pushed.deleted,
        valueChanged: pushed.valueChanged,
        updatedBy: input.userId,
        updatedAt: now,
      });
      const action: ActivityEntry["action"] = !current
        ? "item.create"
        : pushed.deleted && !current.deletedAt
          ? "item.delete"
          : !pushed.deleted && current.deletedAt
            ? "item.restore"
            : "item.update";
      return { status: "accepted" as const, version, action };
    });

    if (outcome.status === "accepted") {
      results.push({
        id: pushed.id,
        status: "accepted",
        version: outcome.version,
      });
      if (vault.project.workspaceId) {
        log.push({
          workspaceId: vault.project.workspaceId,
          projectId: vault.project.id,
          secretId: pushed.id,
          actorId: input.userId,
          action: outcome.action,
          label: vault.project.name,
          ip: input.ip,
        });
      }
    } else {
      results.push({ id: pushed.id, ...outcome });
    }
  }

  await logActivity(db, log);
  return { results };
}
