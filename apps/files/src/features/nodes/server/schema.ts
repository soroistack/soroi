import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
  bigint,
  index,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const filesSchema = pgSchema("files");

export type NodeKind = "folder" | "file";
export type ShareRole = "view" | "edit";

// A file or a folder. Workspace and user ids point at Soroi Account's "auth" schema, without
// foreign keys. Every node belongs to one person (`ownerId`): files are private until shared.
// A node inside someone's folder belongs to the folder's owner, also when an editor added it.
export const node = filesSchema.table(
  "node",
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid().notNull(),
    ownerId: uuid().notNull(),
    // Null: the top of the owner's "My files".
    parentId: uuid().references((): AnyPgColumn => node.id, {
      onDelete: "cascade",
    }),
    kind: text().$type<NodeKind>().notNull(),
    name: text().notNull(),
    mime: text().notNull().default(""),
    size: bigint({ mode: "number" }).notNull().default(0),
    // The object in the bucket or under FILES_DIR. A new version gets a new key.
    blobKey: text(),
    createdBy: uuid().notNull(),
    updatedBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    // Set on the node the person put in the trash. Its children stay as they are.
    trashedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    index().on(table.workspaceId, table.ownerId, table.parentId),
    index().on(table.parentId),
    index().on(table.trashedAt),
  ],
);

// One person with access, or one link. A share on a folder covers everything in it.
export const share = filesSchema.table(
  "share",
  {
    id: uuid().primaryKey().defaultRandom(),
    nodeId: uuid()
      .notNull()
      .references(() => node.id, { onDelete: "cascade" }),
    workspaceId: uuid().notNull(),
    // A member of the workspace, or null for a link.
    userId: uuid(),
    // The secret of a link. Turning the link off deletes the row, so the token never comes back.
    token: text().unique(),
    role: text().$type<ShareRole>().notNull(),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("share_member").on(table.nodeId, table.userId),
    uniqueIndex("share_link")
      .on(table.nodeId)
      .where(sql`${table.token} is not null`),
    index().on(table.userId),
  ],
);
