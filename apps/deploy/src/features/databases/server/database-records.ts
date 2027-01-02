import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, inArray, ne } from "drizzle-orm";
import { z } from "zod/v4";
import { ManagedDatabase } from "~/features/databases/server/schema";

export type DatabaseRow = typeof ManagedDatabase.$inferSelect;

export const DATABASE_NOT_FOUND = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Database not found." });

// By Dokkr ID within the workspace. Another workspace's database is NOT_FOUND.
export async function findDatabase(
  db: DbOrTx,
  workspaceId: string,
  id: string,
  options: { allowDeleted?: boolean } = {},
) {
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db
    .select()
    .from(ManagedDatabase)
    .where(
      and(
        eq(ManagedDatabase.id, id),
        eq(ManagedDatabase.workspaceId, workspaceId),
        options.allowDeleted
          ? undefined
          : ne(ManagedDatabase.status, "deleted"),
      ),
    );
  return row ?? null;
}

export async function requireDatabase(
  db: DbOrTx,
  workspaceId: string,
  id: string,
  options: { allowDeleted?: boolean } = {},
) {
  const row = await findDatabase(db, workspaceId, id, options);
  if (!row) throw DATABASE_NOT_FOUND();
  return row;
}

export async function listDatabases(db: DbOrTx, workspaceId: string) {
  return db
    .select()
    .from(ManagedDatabase)
    .where(
      and(
        eq(ManagedDatabase.workspaceId, workspaceId),
        ne(ManagedDatabase.status, "deleted"),
      ),
    )
    .orderBy(asc(ManagedDatabase.createdAt));
}

export async function listDatabasesByIds(db: DbOrTx, ids: string[]) {
  if (ids.length === 0) return [];
  return db
    .select()
    .from(ManagedDatabase)
    .where(inArray(ManagedDatabase.id, ids));
}
