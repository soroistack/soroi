import { primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { photosSchema } from "~/features/media/server/schema";

// One password per person and workspace for the private collection. Not the account password.
export const privateVault = photosSchema.table(
  "private_vault",
  {
    workspaceId: uuid().notNull(),
    ownerId: uuid().notNull(),
    // scrypt: "<salt hex>:<hash hex>".
    passwordHash: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.workspaceId, table.ownerId] })],
);
