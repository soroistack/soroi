import {
  customType,
  integer,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { notesSchema } from "~/features/pages/server/schema";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

// Images live in Postgres, so Notes needs no object storage. Uploads are capped at 10 MB.
export const file = notesSchema.table("file", {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid().notNull(),
  mime: text().notNull(),
  size: integer().notNull(),
  bytes: bytea().notNull(),
  createdBy: uuid().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
