import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { secretsSchema } from "~/platform/pg-schema";

export const project = secretsSchema.table(
  "project",
  {
    id: uuid().primaryKey(),
    // A team vault belongs to a workspace. A personal vault belongs to ownerId and no workspace.
    kind: text({ enum: ["team", "personal"] })
      .notNull()
      .default("team"),
    // Points at auth.workspaces(id). The foreign key is in a hand-written migration.
    workspaceId: uuid(),
    ownerId: uuid(),
    name: text().notNull(),
    // The server-sealed data key of a project from before end-to-end encryption.
    wrappedKey: text(),
    // Current end-to-end key version. Null until the project moves to end-to-end encryption.
    keyVersion: integer(),
    // Set by a revoke. Item writes wait until a member makes a new key version.
    rotateDue: boolean().notNull().default(false),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index().on(t.workspaceId),
    uniqueIndex("project_one_personal")
      .on(t.ownerId)
      .where(sql`${t.kind} = 'personal'`),
    check(
      "project_kind_owner",
      sql`(${t.kind} = 'team' and ${t.workspaceId} is not null) or (${t.kind} = 'personal' and ${t.ownerId} is not null and ${t.workspaceId} is null)`,
    ),
  ],
);
