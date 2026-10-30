import type { StorageBoxTypeCache } from "~/features/billing/server/pricing-cache";
import type {
  CloudDeps,
  CloudResourceRow,
} from "~/features/cloud-resources/server/service";
import type { DbOrTx } from "~/platform/db";
import type { StorageBoxProvider } from "~/providers/hetzner/capabilities";
import { TRPCError } from "@trpc/server";
import { and, desc, eq } from "drizzle-orm";
import {
  defaultCloudDeps,
  getResource,
  listResources,
  updateResourceData,
} from "~/features/cloud-resources/server/service";
import {
  StorageBoxContents,
  StorageBoxSecret,
} from "~/features/storage-boxes/server/schema";

type StorageBoxRow = CloudResourceRow<"storage_box">;

// Billing reads the server env, so it loads on first use.
const billing = () => import("~/features/billing/server/service");

export function usageRef(projectId: string, hetznerId: number | string) {
  return `${projectId}:storage_box:${hetznerId}`;
}

export function storageBoxNotFound() {
  return new TRPCError({
    code: "NOT_FOUND",
    message: "Storage Box not found.",
  });
}

export async function getOwnedStorageBox(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  const row = await getResource(db, workspaceId, "storage_box", id);
  if (!row) throw storageBoxNotFound();
  return row;
}

export async function storageBoxProviderFor(
  db: DbOrTx,
  row: { hetznerProjectId: string },
  deps: CloudDeps = defaultCloudDeps,
) {
  const providers = await deps.providers(
    db,
    row.hetznerProjectId,
    "interactive",
  );
  return providers.storageBox;
}

export async function quoteStorageBox(
  input: { type: string; location: string },
  cache?: StorageBoxTypeCache,
) {
  return (await billing()).quoteStorageBox(input, cache);
}

export async function listStorageBoxTypes(cache?: StorageBoxTypeCache) {
  return (await billing()).storageBoxTypePrices(cache);
}

type Quote = Awaited<ReturnType<typeof quoteStorageBox>>;

function firstLine(quote: Quote) {
  const [line] = quote.lines;
  if (!line) throw new Error("Storage Box quote has no line.");
  return line;
}

export async function openStorageBoxUsage(
  db: DbOrTx,
  input: { workspaceId: string; resourceRef: string; quote: Quote },
) {
  await (
    await billing()
  ).openUsage(db, {
    workspaceId: input.workspaceId,
    resourceRef: input.resourceRef,
    line: firstLine(input.quote),
  });
}

export async function changeStorageBoxUsage(
  db: DbOrTx,
  input: { workspaceId: string; resourceRef: string; quote: Quote },
) {
  await (
    await billing()
  ).changeUsage(db, {
    workspaceId: input.workspaceId,
    resourceRef: input.resourceRef,
    line: firstLine(input.quote),
  });
}

export async function closeStorageBoxUsage(
  db: DbOrTx,
  workspaceId: string,
  resourceRef: string,
) {
  await (await billing()).closeUsage(db, { workspaceId, resourceRef });
}

// Encrypts a generated password for its one reveal. Secrets load on use: they read the env.
export async function storeSecret(
  db: DbOrTx,
  input: {
    workspaceId: string;
    userId: string;
    resourceId: string;
    subaccountId: string | null;
    username: string | null;
    password: string;
  },
) {
  const { secrets } = await import("~/platform/secrets");
  const [row] = await db
    .insert(StorageBoxSecret)
    .values({
      workspaceId: input.workspaceId,
      userId: input.userId,
      resourceId: input.resourceId,
      subaccountId: input.subaccountId,
      username: input.username,
      encryptedPassword: secrets.encrypt(input.password),
    })
    .returning({ id: StorageBoxSecret.id });
  if (!row) throw new Error("No secret row.");
  return row.id;
}

// Returns the password once and deletes it. A second call finds nothing.
export async function revealPassword(
  db: DbOrTx,
  input: { workspaceId: string; userId: string; secretId: string },
) {
  const [row] = await db
    .delete(StorageBoxSecret)
    .where(
      and(
        eq(StorageBoxSecret.id, input.secretId),
        eq(StorageBoxSecret.workspaceId, input.workspaceId),
        eq(StorageBoxSecret.userId, input.userId),
      ),
    )
    .returning({
      username: StorageBoxSecret.username,
      encryptedPassword: StorageBoxSecret.encryptedPassword,
    });
  if (!row) return null;
  const { secrets } = await import("~/platform/secrets");
  return {
    username: row.username,
    password: secrets.decrypt(row.encryptedPassword),
  };
}

export async function dropSecrets(db: DbOrTx, resourceId: string) {
  await db
    .delete(StorageBoxSecret)
    .where(eq(StorageBoxSecret.resourceId, resourceId));
}

// Rewrites the box mirror and its sub-accounts and snapshots from Hetzner after a change.
export async function syncStorageBox(
  db: DbOrTx,
  provider: StorageBoxProvider,
  row: { id: string; hetznerId: string; workspaceId: string | null },
) {
  const hetznerId = Number(row.hetznerId);
  const [fresh, subaccounts, snapshots] = await Promise.all([
    provider.getStorageBox(hetznerId),
    provider.listSubaccounts(hetznerId),
    provider.listSnapshots(hetznerId),
  ]);
  if (fresh) {
    await updateResourceData(db, {
      id: row.id,
      kind: "storage_box",
      data: fresh,
    });
  }
  if (!row.workspaceId) return { subaccounts, snapshots };
  const values = { subaccounts, snapshots, syncedAt: new Date() };
  await db
    .insert(StorageBoxContents)
    .values({ resourceId: row.id, workspaceId: row.workspaceId, ...values })
    .onConflictDoUpdate({ target: StorageBoxContents.resourceId, set: values });
  return { subaccounts, snapshots };
}

export async function readContents(db: DbOrTx, resourceId: string) {
  const [row] = await db
    .select({
      subaccounts: StorageBoxContents.subaccounts,
      snapshots: StorageBoxContents.snapshots,
      syncedAt: StorageBoxContents.syncedAt,
    })
    .from(StorageBoxContents)
    .where(eq(StorageBoxContents.resourceId, resourceId));
  return row ?? { subaccounts: [], snapshots: [], syncedAt: null };
}

function summarize(row: StorageBoxRow) {
  return {
    id: row.id,
    name: row.name,
    status: row.data.status,
    type: row.data.type.name,
    location: row.data.location,
    sizeBytes: row.data.type.sizeBytes,
    usedBytes: row.data.usage.totalBytes,
    server: row.data.server,
    username: row.data.username,
    createdAt: row.createdAt,
  };
}

export async function listStorageBoxes(db: DbOrTx, workspaceId: string) {
  const rows = await listResources(db, workspaceId, "storage_box");
  return rows.map(summarize);
}

// One box with access, connection details, sub-accounts and snapshots. No passwords.
export async function getStorageBoxDetail(
  db: DbOrTx,
  input: { workspaceId: string; userId?: string; storageBoxId: string },
) {
  const row = await getResource(
    db,
    input.workspaceId,
    "storage_box",
    input.storageBoxId,
  );
  if (!row) return null;
  const contents = await readContents(db, row.id);
  const pending = input.userId
    ? await db
        .select({
          id: StorageBoxSecret.id,
          username: StorageBoxSecret.username,
          createdAt: StorageBoxSecret.createdAt,
        })
        .from(StorageBoxSecret)
        .where(
          and(
            eq(StorageBoxSecret.resourceId, row.id),
            eq(StorageBoxSecret.userId, input.userId),
          ),
        )
        .orderBy(desc(StorageBoxSecret.createdAt))
    : [];
  return {
    ...summarize(row),
    usage: row.data.usage,
    access: row.data.access,
    snapshotPlan: row.data.snapshotPlan,
    subaccounts: contents.subaccounts.map((sub) => ({
      id: sub.id,
      name: sub.name,
      username: sub.username,
      server: sub.server,
      homeDirectory: sub.homeDirectory,
      access: sub.access,
      description: sub.description,
      createdAt: sub.createdAt,
    })),
    snapshots: contents.snapshots.map((snapshot) => ({
      id: snapshot.id,
      name: snapshot.name,
      description: snapshot.description,
      sizeBytes: snapshot.sizeBytes,
      automatic: snapshot.automatic,
      createdAt: snapshot.createdAt,
    })),
    contentsSyncedAt: contents.syncedAt,
    pendingReveals: pending,
  };
}

// Reads the box, its sub-accounts and snapshots again, e.g. while it initializes.
export async function refreshStorageBox(
  db: DbOrTx,
  workspaceId: string,
  storageBoxId: string,
  deps: CloudDeps = defaultCloudDeps,
) {
  const row = await getOwnedStorageBox(db, workspaceId, storageBoxId);
  const provider = await storageBoxProviderFor(db, row, deps);
  await syncStorageBox(db, provider, row);
  return { id: row.id };
}
