import { pgSchema } from "drizzle-orm/pg-core";

// Read-only view of the tables Soroi Account owns and migrates (@soroi/auth, schema "auth").
// drizzle-kit does not see this file (it is not a *schema.ts), so Deploy never migrates them.
const authSchema = pgSchema("auth");

export const IdentityUser = authSchema.table("users", (t) => ({
  id: t.uuid().primaryKey(),
  email: t.text().notNull(),
  emailVerifiedAt: t.timestamp({ withTimezone: true }),
  name: t.text(),
  createdAt: t.timestamp({ withTimezone: true }).notNull(),
}));

export const IdentityWorkspace = authSchema.table("workspaces", (t) => ({
  id: t.uuid().primaryKey(),
  name: t.text().notNull(),
  createdAt: t.timestamp({ withTimezone: true }).notNull(),
}));

export const IdentityMember = authSchema.table("members", (t) => ({
  workspaceId: t.uuid().notNull(),
  userId: t.uuid().notNull(),
  role: t.text().notNull(),
  createdAt: t.timestamp({ withTimezone: true }).notNull(),
}));
