import type { z } from "zod/v4";
import type {
  createBackupBoxInput,
  registerBackupBoxInput,
  updateBackupBoxInput,
} from "~/features/backup-boxes/backup-boxes";
import type { ProjectProviderFactory } from "~/features/cloud-resources/server/project-providers";
import type { SecretBox } from "~/features/databases/server/agent-commands";
import type { DbOrTx } from "~/platform/db";
import type { Action } from "~/providers/hetzner/actions";
import type { StorageBoxProvider } from "~/providers/hetzner/capabilities";
import type { Clock } from "~/providers/hetzner/clock";
import type { StorageBox } from "~/providers/hetzner/resources/storage-boxes";
import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lte,
  sql,
} from "drizzle-orm";
import { SHARED_BACKUP_RETENTION_DAYS } from "~/features/app-databases/app-databases";
import {
  recordEvent,
  SYSTEM_AUDIT_ACTOR,
} from "~/features/audit/server/service";
import {
  BACKUP_BOX_SNAPSHOT_PLAN,
  BACKUP_SSH_PORT,
  backupHomeDirectory,
  canTakeAccount,
  MAX_SUBACCOUNTS_PER_BOX,
  parseHostKeys,
  pickBackupBox,
} from "~/features/backup-boxes/backup-boxes";
import {
  BackupAccount,
  BackupBox,
} from "~/features/backup-boxes/server/schema";
import { generateStorageBoxPassword } from "~/features/storage-boxes/server/password";
import { hasHetznerCode } from "~/providers/hetzner/errors";

// Tests pass the fake Hetzner, a manual clock and their own secret box.
export interface BackupBoxDeps {
  providers: ProjectProviderFactory;
  box: SecretBox;
  clock?: Clock;
  now: () => Date;
}

export type BackupBoxRow = typeof BackupBox.$inferSelect;
export type BackupAccountRow = typeof BackupAccount.$inferSelect;

// What the agent needs to reach the account. The password is plain text: seal it right away.
export interface BackupTarget {
  host: string;
  port: number;
  user: string;
  password: string;
  hostKeys: string[];
  credentialVersion: number;
}

type Failure =
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "invalid"; message: string };

function invalid(message: string): Failure {
  return { ok: false, reason: "invalid", message };
}

async function storageBoxes(
  db: DbOrTx,
  deps: Pick<BackupBoxDeps, "providers">,
  projectId: string,
  priority: "interactive" | "background" = "interactive",
) {
  return (await deps.providers(db, projectId, priority)).storageBox;
}

async function finish(
  provider: StorageBoxProvider,
  action: Action,
  clock: Clock | undefined,
) {
  const done = await provider.waitForStorageBoxAction(action.id, { clock });
  if (done.status === "error") {
    throw new Error(
      `Storage Box action ${done.command} failed: ${done.error?.message ?? "unknown error"}`,
    );
  }
}

async function requireBackupsProject(db: DbOrTx, projectId: string) {
  // Loaded on use: the project pool reads the env, and the operation registry imports this file.
  const { getProject } = await import("~/features/project-pool/server/service");
  const project = await getProject(db, projectId);
  if (!project) return null;
  return project.purpose === "backups" ? project : null;
}

export async function listBackupBoxes(db: DbOrTx) {
  return db.select().from(BackupBox).orderBy(asc(BackupBox.createdAt));
}

export async function listBackupBoxesOfProject(db: DbOrTx, projectId: string) {
  const rows = await db
    .select()
    .from(BackupBox)
    .where(eq(BackupBox.hetznerProjectId, projectId))
    .orderBy(asc(BackupBox.createdAt));
  return rows.map((row) => ({
    ...row,
    hostKeyCount: row.hostKeys.length,
    takesAccounts: canTakeAccount({
      ...row,
      hostKeyCount: row.hostKeys.length,
    }),
  }));
}

async function insertBox(
  db: DbOrTx,
  input: {
    projectId: string;
    box: StorageBox;
    subaccountLimit: number;
    subaccountCount: number;
    hostKeys: string[];
    snapshotPlanEnabled: boolean;
    now: Date;
  },
) {
  if (!input.box.server) throw new Error("The Storage Box has no host yet.");
  const [row] = await db
    .insert(BackupBox)
    .values({
      hetznerProjectId: input.projectId,
      hetznerId: input.box.id,
      name: input.box.name,
      location: input.box.location,
      host: input.box.server,
      capacityBytes: input.box.type.sizeBytes,
      usedBytes: input.box.usage.totalBytes,
      subaccountLimit: Math.min(input.subaccountLimit, MAX_SUBACCOUNTS_PER_BOX),
      subaccountCount: input.subaccountCount,
      hostKeys: input.hostKeys,
      snapshotPlanEnabled: input.snapshotPlanEnabled,
      statsSyncedAt: input.now,
    })
    .onConflictDoNothing()
    .returning();
  return row ?? null;
}

async function subaccountLimitOf(provider: StorageBoxProvider, type: string) {
  const types = await provider.listStorageBoxTypes();
  return (
    types.find((entry) => entry.name === type)?.subaccountsLimit ??
    MAX_SUBACCOUNTS_PER_BOX
  );
}

// Daily Storage Box snapshots: a second safety net under the pgBackRest repositories.
async function ensureSnapshotPlan(
  provider: StorageBoxProvider,
  box: StorageBox,
  clock: Clock | undefined,
) {
  if (box.snapshotPlan) return;
  await finish(
    provider,
    await provider.enableSnapshotPlan(box.id, BACKUP_BOX_SNAPSHOT_PLAN),
    clock,
  );
}

// Adopts a Storage Box an operator made in the Hetzner Console. Existing sub-accounts count against its slots.
export async function registerBackupBox(
  db: DbOrTx,
  input: z.output<typeof registerBackupBoxInput>,
  deps: BackupBoxDeps,
) {
  if (!(await requireBackupsProject(db, input.projectId))) {
    return invalid("Pick a project with the purpose Backups.");
  }
  const keys = parseHostKeys(input.hostKeys);
  if (!keys.ok) return invalid(`Not a host key: ${keys.line}`);
  const provider = await storageBoxes(db, deps, input.projectId);
  const box = await provider.getStorageBox(input.hetznerId);
  if (!box) return invalid("This project has no Storage Box with that ID.");
  if (!box.server) return invalid("The Storage Box is not ready yet.");
  const existing = await provider.listSubaccounts(box.id);
  await ensureSnapshotPlan(provider, box, deps.clock);
  const row = await insertBox(db, {
    projectId: input.projectId,
    box,
    subaccountLimit: await subaccountLimitOf(provider, box.type.name),
    subaccountCount: existing.length,
    hostKeys: keys.keys,
    snapshotPlanEnabled: true,
    now: deps.now(),
  });
  if (!row) return invalid("Soroi Deploy already uses this Storage Box.");
  return { ok: true as const, box: row };
}

// Orders a new Storage Box in a backups project. Dokkr pays for it. Only SSH is on, and only from
// inside Hetzner. Nobody needs the main password, so Dokkr does not keep it.
export async function createBackupBox(
  db: DbOrTx,
  input: z.output<typeof createBackupBoxInput>,
  deps: BackupBoxDeps,
) {
  if (!(await requireBackupsProject(db, input.projectId))) {
    return invalid("Pick a project with the purpose Backups.");
  }
  const provider = await storageBoxes(db, deps, input.projectId);
  const created = await provider.createStorageBox({
    name: input.name,
    type: input.type,
    location: input.location,
    password: generateStorageBoxPassword(),
    access: {
      reachableExternally: false,
      samba: false,
      ssh: true,
      webdav: false,
      zfs: false,
    },
    labels: { "dokkr/purpose": "shared-postgres-backups" },
  });
  await finish(provider, created.action, deps.clock);
  const box =
    (await provider.getStorageBox(created.storageBox.id)) ?? created.storageBox;
  await ensureSnapshotPlan(provider, box, deps.clock);
  const row = await insertBox(db, {
    projectId: input.projectId,
    box,
    subaccountLimit: await subaccountLimitOf(provider, box.type.name),
    subaccountCount: 0,
    // An operator adds them after `ssh-keyscan` from a Hetzner server. Until then the box takes no accounts.
    hostKeys: [],
    snapshotPlanEnabled: true,
    now: deps.now(),
  });
  if (!row) throw new Error("Backup box insert returned no row.");
  return { ok: true as const, box: row };
}

export async function updateBackupBox(
  db: DbOrTx,
  input: z.output<typeof updateBackupBoxInput>,
) {
  const keys = parseHostKeys(input.hostKeys);
  if (!keys.ok) return invalid(`Not a host key: ${keys.line}`);
  const [row] = await db
    .update(BackupBox)
    .set({ hostKeys: keys.keys, acceptsAccounts: input.acceptsAccounts })
    .where(eq(BackupBox.id, input.boxId))
    .returning();
  if (!row) return { ok: false as const, reason: "not_found" as const };
  return { ok: true as const, box: row };
}

export async function recordBoxEvent(
  db: DbOrTx,
  input: {
    actor: { id: string; email: string };
    type: "backup_box.added" | "backup_box.updated";
    box: BackupBoxRow;
    ip: string | null;
    userAgent: string | null;
  },
) {
  await recordEvent(db, {
    workspaceId: null,
    actor: { type: "operator", id: input.actor.id, label: input.actor.email },
    type: input.type,
    subject: { type: "backup_box", id: input.box.id, label: input.box.name },
    details: {
      hetznerId: input.box.hetznerId,
      host: input.box.host,
      hostKeys: input.box.hostKeys.length,
      acceptsAccounts: input.box.acceptsAccounts,
    },
    ip: input.ip,
    userAgent: input.userAgent,
  });
}

// Whether a new app server can get backups now. Plans use it; it reserves nothing.
export async function hasBackupCapacity(db: DbOrTx) {
  const rows = await db.select().from(BackupBox);
  return rows.some((row) =>
    canTakeAccount({ ...row, hostKeyCount: row.hostKeys.length }),
  );
}

export async function findBackupAccount(db: DbOrTx, appServerId: string) {
  const [row] = await db
    .select()
    .from(BackupAccount)
    .where(
      and(
        eq(BackupAccount.appServerId, appServerId),
        eq(BackupAccount.status, "active"),
      ),
    );
  return row ?? null;
}

export async function backupTargetOf(
  db: DbOrTx,
  accountId: string,
  box: SecretBox,
): Promise<BackupTarget | null> {
  const [row] = await db
    .select({ account: BackupAccount, hostKeys: BackupBox.hostKeys })
    .from(BackupAccount)
    .innerJoin(BackupBox, eq(BackupBox.id, BackupAccount.boxId))
    .where(
      and(eq(BackupAccount.id, accountId), eq(BackupAccount.status, "active")),
    );
  if (!row?.account.encryptedPassword || row.hostKeys.length === 0) return null;
  return {
    host: row.account.host,
    port: BACKUP_SSH_PORT,
    user: row.account.username,
    password: box.decrypt(row.account.encryptedPassword),
    hostKeys: row.hostKeys,
    credentialVersion: row.account.credentialVersion,
  };
}

const SUBACCOUNT_ACCESS = {
  reachableExternally: false,
  samba: false,
  ssh: true,
  webdav: false,
  readonly: false,
};

// Gives the app server its own sub-account, once. The home folder is the only thing it can see.
// Null when no box has a free slot: the server then runs without backups.
export async function ensureBackupAccount(
  db: DbOrTx,
  input: { appServerId: string; workspaceId: string; location: string | null },
  deps: BackupBoxDeps,
) {
  const existing = await findBackupAccount(db, input.appServerId);
  if (existing) return existing;
  return db.transaction(async (tx) => {
    // Locks the boxes, so parallel servers cannot take the same last slot.
    const boxes = await tx
      .select()
      .from(BackupBox)
      .orderBy(asc(BackupBox.id))
      .for("update");
    const chosen = pickBackupBox(
      boxes.map((row) => ({ ...row, hostKeyCount: row.hostKeys.length })),
      input.location,
    );
    if (!chosen) return null;
    const provider = await storageBoxes(tx, deps, chosen.hetznerProjectId);
    const homeDirectory = backupHomeDirectory(input.appServerId);
    const password = generateStorageBoxPassword();
    // A retry after a crash finds the sub-account it made before and takes it over with a new password.
    const leftover = (await provider.listSubaccounts(chosen.hetznerId)).find(
      (entry) => entry.homeDirectory.replace(/^\/+/, "") === homeDirectory,
    );
    let subaccountId: number;
    if (leftover) {
      subaccountId = leftover.id;
      await finish(
        provider,
        await provider.resetSubaccountPassword(
          chosen.hetznerId,
          subaccountId,
          password,
        ),
        deps.clock,
      );
    } else {
      const created = await provider.createSubaccount(chosen.hetznerId, {
        homeDirectory,
        password,
        access: SUBACCOUNT_ACCESS,
        description: `Soroi Deploy shared Postgres backups of app server ${input.appServerId}`,
        labels: {
          "dokkr/purpose": "shared-postgres-backups",
          "dokkr/app-server": input.appServerId,
        },
      });
      subaccountId = created.subaccountId;
      await finish(provider, created.action, deps.clock);
    }
    const subaccount = await provider.getSubaccount(
      chosen.hetznerId,
      subaccountId,
    );
    if (!subaccount) throw new Error("The new sub-account is gone.");
    const [account] = await tx
      .insert(BackupAccount)
      .values({
        boxId: chosen.id,
        appServerId: input.appServerId,
        workspaceId: input.workspaceId,
        hetznerSubaccountId: subaccount.id,
        username: subaccount.username,
        host: subaccount.server,
        homeDirectory,
        encryptedPassword: deps.box.encrypt(password),
        status: "active",
      })
      .returning();
    if (!account) throw new Error("Backup account insert returned no row.");
    if (!leftover) {
      await tx
        .update(BackupBox)
        .set({ subaccountCount: sql`${BackupBox.subaccountCount} + 1` })
        .where(eq(BackupBox.id, chosen.id));
    }
    return account;
  });
}

// A new password at Hetzner and a new version, so the agent makes and installs a new key.
// The old password stops working at once; the old key goes when the agent replaces authorized_keys.
export async function rotateBackupAccount(
  db: DbOrTx,
  accountId: string,
  deps: BackupBoxDeps,
) {
  const [row] = await db
    .select({ account: BackupAccount, box: BackupBox })
    .from(BackupAccount)
    .innerJoin(BackupBox, eq(BackupBox.id, BackupAccount.boxId))
    .where(
      and(eq(BackupAccount.id, accountId), eq(BackupAccount.status, "active")),
    );
  if (!row) throw new Error("The backup account is gone.");
  const provider = await storageBoxes(db, deps, row.box.hetznerProjectId);
  const password = generateStorageBoxPassword();
  await finish(
    provider,
    await provider.resetSubaccountPassword(
      row.box.hetznerId,
      row.account.hetznerSubaccountId,
      password,
    ),
    deps.clock,
  );
  const [updated] = await db
    .update(BackupAccount)
    .set({
      encryptedPassword: deps.box.encrypt(password),
      credentialVersion: sql`${BackupAccount.credentialVersion} + 1`,
      rotatedAt: deps.now(),
    })
    .where(eq(BackupAccount.id, accountId))
    .returning();
  if (!updated) throw new Error("The backup account is gone.");
  return updated;
}

// The server is gone: its backups stay for `retentionDays`, then the purge job deletes the sub-account.
export async function schedulePurges(
  db: DbOrTx,
  gone: ReadonlyMap<string, Date>,
  retentionDays: number,
) {
  for (const [appServerId, goneAt] of gone) {
    await db
      .update(BackupAccount)
      .set({
        purgeAfter: new Date(goneAt.getTime() + retentionDays * 86_400_000),
      })
      .where(
        and(
          eq(BackupAccount.appServerId, appServerId),
          eq(BackupAccount.status, "active"),
          isNull(BackupAccount.purgeAfter),
        ),
      );
  }
}

// A server that needs its account again keeps it: the purge no longer deletes it.
export async function keepBackupAccount(db: DbOrTx, accountId: string) {
  const [row] = await db
    .update(BackupAccount)
    .set({ purgeAfter: null })
    .where(
      and(eq(BackupAccount.id, accountId), eq(BackupAccount.status, "active")),
    )
    .returning();
  return row ?? null;
}

export async function activeAccountServers(db: DbOrTx) {
  const rows = await db
    .select({ appServerId: BackupAccount.appServerId })
    .from(BackupAccount)
    .where(
      and(eq(BackupAccount.status, "active"), isNull(BackupAccount.purgeAfter)),
    );
  return rows.map((row) => row.appServerId);
}

// Deletes the sub-accounts whose purge time has come. The credentials stop working at once.
// Hetzner keeps the files of a deleted sub-account in the main box, so the operator console
// lists the folder for cleanup.
export async function purgeDueAccounts(db: DbOrTx, deps: BackupBoxDeps) {
  const now = deps.now();
  const due = await db
    .select({ account: BackupAccount, box: BackupBox })
    .from(BackupAccount)
    .innerJoin(BackupBox, eq(BackupBox.id, BackupAccount.boxId))
    .where(
      and(
        eq(BackupAccount.status, "active"),
        isNotNull(BackupAccount.purgeAfter),
        lte(BackupAccount.purgeAfter, now),
      ),
    );
  let purged = 0;
  for (const { account, box } of due) {
    try {
      const provider = await storageBoxes(
        db,
        deps,
        box.hetznerProjectId,
        "background",
      );
      try {
        await finish(
          provider,
          await provider.deleteSubaccount(
            box.hetznerId,
            account.hetznerSubaccountId,
          ),
          deps.clock,
        );
      } catch (error) {
        if (!hasHetznerCode(error, "not_found")) throw error;
      }
      await db.transaction(async (tx) => {
        await tx
          .update(BackupAccount)
          .set({ status: "deleted", encryptedPassword: null, deletedAt: now })
          .where(eq(BackupAccount.id, account.id));
        await tx
          .update(BackupBox)
          .set({
            subaccountCount: sql`greatest(${BackupBox.subaccountCount} - 1, 0)`,
          })
          .where(eq(BackupBox.id, box.id));
        await recordEvent(tx, {
          workspaceId: null,
          actor: SYSTEM_AUDIT_ACTOR,
          type: "backup_account.purged",
          subject: { type: "backup_box", id: box.id, label: box.name },
          details: {
            appServerId: account.appServerId,
            workspaceId: account.workspaceId,
            username: account.username,
            homeDirectory: account.homeDirectory,
          },
        });
      });
      purged += 1;
    } catch (error) {
      console.error(
        `Soroi Deploy could not delete backup sub-account ${account.username}`,
        error instanceof Error ? error.message : error,
      );
    }
  }
  return purged;
}

// Home folders of deleted sub-accounts still hold data until an operator removes them.
export async function foldersToClean(db: DbOrTx, boxIds: string[]) {
  if (boxIds.length === 0) return [];
  return db
    .select({
      boxId: BackupAccount.boxId,
      homeDirectory: BackupAccount.homeDirectory,
      deletedAt: BackupAccount.deletedAt,
    })
    .from(BackupAccount)
    .where(
      and(
        inArray(BackupAccount.boxId, boxIds),
        eq(BackupAccount.status, "deleted"),
      ),
    )
    .orderBy(asc(BackupAccount.deletedAt));
}

// Disk use from Hetzner, so box selection sees full boxes. Best effort.
export async function syncBoxStats(db: DbOrTx, deps: BackupBoxDeps) {
  for (const row of await listBackupBoxes(db)) {
    try {
      const provider = await storageBoxes(
        db,
        deps,
        row.hetznerProjectId,
        "background",
      );
      const box = await provider.getStorageBox(row.hetznerId);
      if (!box) continue;
      await db
        .update(BackupBox)
        .set({
          usedBytes: box.usage.totalBytes,
          capacityBytes: box.type.sizeBytes,
          snapshotPlanEnabled: box.snapshotPlan !== null,
          statsSyncedAt: deps.now(),
        })
        .where(eq(BackupBox.id, row.id));
    } catch (error) {
      console.error(
        `Soroi Deploy could not read backup box ${row.name}`,
        error instanceof Error ? error.message : error,
      );
    }
  }
}

export async function defaultBackupBoxDeps(): Promise<BackupBoxDeps> {
  const { hetznerProjectProviders } =
    await import("~/features/cloud-resources/server/project-providers");
  const { defaultSecretBox } =
    await import("~/features/databases/server/agent-commands");
  return {
    providers: hetznerProjectProviders,
    box: await defaultSecretBox(),
    now: () => new Date(),
  };
}

// Finds accounts of deleted servers, schedules their purge after the backup retention,
// and deletes those that are due.
export async function runBackupAccountPurge(db: DbOrTx, deps: BackupBoxDeps) {
  const { goneAppServers } = await import("~/features/apps/server/service");
  const gone = await goneAppServers(
    db,
    await activeAccountServers(db),
    deps.now(),
  );
  await schedulePurges(db, gone, SHARED_BACKUP_RETENTION_DAYS);
  const purged = await purgeDueAccounts(db, deps);
  await syncBoxStats(db, deps);
  return { scheduled: gone.size, purged };
}
