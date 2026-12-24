import {
  customType,
  integer,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { issuesSchema } from "~/platform/db-schema";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

// Images of descriptions and comments live in Postgres, so Issues needs no object storage.
// The text points at them by URL, so a new issue can hold an image before it is saved.
export const file = issuesSchema.table("file", {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid().notNull(),
  mime: text().notNull(),
  size: integer().notNull(),
  bytes: bytea().notNull(),
  createdBy: uuid().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
