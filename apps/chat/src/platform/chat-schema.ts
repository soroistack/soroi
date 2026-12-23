import { sql } from "drizzle-orm";
import { customType, pgSchema } from "drizzle-orm/pg-core";

// The suite apps share one database. Chat keeps its tables in its own schema.
// Workspace and user ids point at Soroi Account's "auth" schema, without foreign keys.
export const chatSchema = pgSchema("chat");

const xid8Type = customType<{ data: string; driverData: string }>({
  dataType: () => "xid8",
});

// The transaction that wrote the row last. Sync reads it to find what changed.
// Inserts take it from the default, updates from the chat.stamp_xid trigger.
export const changedIn = () =>
  xid8Type()
    .notNull()
    .default(sql`pg_current_xact_id()`);
