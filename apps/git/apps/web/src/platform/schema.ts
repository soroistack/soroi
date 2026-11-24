import * as accessTokensSchema from "~/features/access-tokens/server/schema";
import * as authSchema from "~/features/accounts/server/auth-schema";
import * as checksSchema from "~/features/checks/server/schema";
import * as integrationsSchema from "~/features/integrations/server/schema";
import * as mergeRequestsSchema from "~/features/merge-requests/server/schema";
import * as pipelinesSchema from "~/features/pipelines/server/schema";
import * as reposSchema from "~/features/repos/server/schema";
import * as sshKeysSchema from "~/features/ssh-keys/server/schema";
import * as webhooksSchema from "~/features/webhooks/server/schema";

// Every feature's Drizzle tables. Add a feature's schema here.
export const schema = {
  ...authSchema,
  ...accessTokensSchema,
  ...checksSchema,
  ...integrationsSchema,
  ...mergeRequestsSchema,
  ...pipelinesSchema,
  ...reposSchema,
  ...sshKeysSchema,
  ...webhooksSchema,
};
