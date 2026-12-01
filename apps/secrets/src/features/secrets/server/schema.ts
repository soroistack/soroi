import { index, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { project } from "~/features/projects/server/schema";
import { secretsSchema } from "~/platform/pg-schema";

export const secret = secretsSchema.table(
  "secret",
  {
    id: uuid().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => project.id, { onDelete: "cascade" }),
    kind: text({ enum: ["login", "api_key", "env", "note"] }).notNull(),
    name: text().notNull(),
    // Shown in lists without a reveal, like other team vaults do.
    url: text(),
    username: text(),
    // JSON of the hidden fields, sealed with the project key. Context: "secret:<id>".
    sealed: text().notNull(),
    createdBy: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedBy: uuid().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    // Last change of a hidden field. A revoke before this time needs no rotation.
    valueChangedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index().on(t.projectId)],
);
