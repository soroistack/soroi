import { sql } from "drizzle-orm";
import {
  boolean,
  index,
  primaryKey,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { project } from "~/features/projects/server/schema";
import { secret } from "~/features/secrets/server/schema";
import { secretsSchema } from "~/platform/pg-schema";

// One row per period of access. A revoke sets revokedAt and keeps the row,
// so the app can list what a person could see after they leave.
export const projectAccess = secretsSchema.table(
  "project_access",
  {
    id: uuid().primaryKey().defaultRandom(),
    projectId: uuid()
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    userId: uuid().notNull(),
    canEdit: boolean().notNull().default(false),
    grantedBy: uuid().notNull(),
    grantedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    revokedBy: uuid(),
    revokedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    uniqueIndex("project_access_active")
      .on(t.projectId, t.userId)
      .where(sql`${t.revokedAt} is null`),
    index().on(t.userId),
  ],
);

// A person said a secret needs no rotation after this revoke.
export const rotationDismissal = secretsSchema.table(
  "rotation_dismissal",
  {
    accessId: uuid()
      .notNull()
      .references(() => projectAccess.id, { onDelete: "cascade" }),
    secretId: uuid()
      .notNull()
      .references(() => secret.id, { onDelete: "cascade" }),
    dismissedBy: uuid().notNull(),
    dismissedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.accessId, t.secretId] })],
);
