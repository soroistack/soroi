import * as authSchema from "~/features/accounts/server/auth-schema";
import * as auditSchema from "~/features/audit/server/schema";
import * as billingSchema from "~/features/billing/server/schema";
import * as cloudResourcesSchema from "~/features/cloud-resources/server/schema";
import * as mcpSchema from "~/features/mcp/server/schema";
import * as operationsSchema from "~/features/operations/server/schema";
import * as projectPoolSchema from "~/features/project-pool/server/schema";
import * as workspacesSchema from "~/features/workspaces/server/schema";

// Every feature's Drizzle tables. Add a feature's schema here so relational queries can see it.
export const schema = {
  ...authSchema,
  ...auditSchema,
  ...billingSchema,
  ...cloudResourcesSchema,
  ...mcpSchema,
  ...operationsSchema,
  ...projectPoolSchema,
  ...workspacesSchema,
};
