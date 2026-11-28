import { user } from "~/features/accounts/server/auth-schema";
import { table } from "~/platform/table";

// gitd finds the user of an SSH key by its SHA256 fingerprint, so a key belongs to one account only.
export const sshKeys = table("ssh_keys", (t) => ({
  id: t.id(),
  userId: t
    .text()
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  name: t.text().notNull(),
  fingerprint: t.text().notNull().unique(),
  publicKey: t.text().notNull(),
  lastUsedAt: t.timestamp(),
  createdAt: t
    .timestamp()
    .$defaultFn(() => new Date())
    .notNull(),
}));
