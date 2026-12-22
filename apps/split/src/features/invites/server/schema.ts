import { index, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { person, splitSchema } from "~/features/groups/server/schema";

// A link that lets one friend take over one guest of a group. Only the hash of its token is kept.
export const inviteLink = splitSchema.table(
  "invite_link",
  {
    tokenHash: text().primaryKey(),
    personId: uuid()
      .notNull()
      .references(() => person.id, { onDelete: "cascade" }),
    createdBy: uuid().notNull(),
    // The account that joined. The link then only opens the group for them.
    usedBy: uuid(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
  },
  (table) => [index().on(table.personId)],
);
