import * as authSchema from "~/features/accounts/server/auth-schema";
import * as auditSchema from "~/features/audit/server/schema";
import * as operationsSchema from "~/features/operations/server/schema";
import * as projectPoolSchema from "~/features/project-pool/server/schema";
import * as workspacesSchema from "~/features/workspaces/server/schema";

// Every feature's Drizzle tables. Add a feature's schema here so relational queries can see it.
export const schema = {
  ...authSchema,
  ...auditSchema,
  ...operationsSchema,
  ...projectPoolSchema,
  ...workspacesSchema,
};
