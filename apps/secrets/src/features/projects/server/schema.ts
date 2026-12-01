import { index, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { secretsSchema } from "~/platform/pg-schema";

export const project = secretsSchema.table(
  "project",
  {
    id: uuid().primaryKey(),
    // Points at auth.workspaces(id). The foreign key is in a hand-written migration.
    workspaceId: uuid().notNull(),
    name: text().notNull(),
    // The project's data key, sealed with VAULT_KEY.
    wrappedKey: text().notNull(),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.workspaceId)],
);
