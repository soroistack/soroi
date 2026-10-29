import * as authSchema from "~/features/accounts/server/auth-schema";
import * as projectPoolSchema from "~/features/project-pool/server/schema";
import * as workspacesSchema from "~/features/workspaces/server/schema";

// Every feature's Drizzle tables. Add a feature's schema here so relational queries can see it.
export const schema = {
  ...authSchema,
  ...projectPoolSchema,
  ...workspacesSchema,
};
