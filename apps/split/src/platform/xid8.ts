import { sql } from "drizzle-orm";
import { customType } from "drizzle-orm/pg-core";

const xid8Type = customType<{ data: string; driverData: string }>({
  dataType: () => "xid8",
});

// The id of the transaction that wrote the row last. Sync reads it to find what changed.
// Inserts take it from the default, updates from the split.stamp_xid trigger.
export const changedIn = () =>
  xid8Type()
    .notNull()
    .default(sql`pg_current_xact_id()`);
