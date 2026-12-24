import { sql } from "drizzle-orm";
import { pgSchema, text, uuid } from "drizzle-orm/pg-core";

// Read-only view of tables that @soroi/auth owns and migrates. drizzle-kit does not see this file.
// Kura reads names here because people who left a workspace are no longer in members().
const authSchema = pgSchema("auth");

export const authUser = authSchema.table("users", {
  id: uuid().primaryKey(),
  email: text().notNull(),
  name: text(),
});

// The e-mail a person picked for the workspace in Account, or their main one. Colleagues see only this one.
export const emailInWorkspace = (workspaceId: string | null) =>
  sql<
    string | null
  >`coalesce((select to_jsonb(m)->>'email' from auth.members m where m.workspace_id = ${workspaceId}::uuid and m.user_id = ${authUser.id}), ${authUser.email})`;
