import { text, timestamp, uuid } from "drizzle-orm/pg-core";
import { photosSchema } from "~/features/media/server/schema";

// One password per person for the private collection. Not the account password.
export const privateVault = photosSchema.table("private_vault", {
  ownerId: uuid().primaryKey(),
  // scrypt: "<salt hex>:<hash hex>".
  passwordHash: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
