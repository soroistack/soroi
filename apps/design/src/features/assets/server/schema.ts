import { customType } from "drizzle-orm/pg-core";
import { project } from "~/features/projects/server/schema";
import { designSchema } from "~/platform/db-schema";

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

// Uploaded images. Kept in Postgres so a self-hosted Kata needs no file store.
export const asset = designSchema.table("asset", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  projectId: t
    .uuid()
    .notNull()
    .references(() => project.id, { onDelete: "cascade" }),
  contentType: t.text().notNull(),
  bytes: bytea().notNull(),
  createdAt: t.timestamp({ withTimezone: true }).notNull().defaultNow(),
}));
