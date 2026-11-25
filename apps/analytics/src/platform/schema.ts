import * as accessTokens from "~/features/access-tokens/server/schema";
import * as auth from "~/features/accounts/server/auth-schema";
import * as ingest from "~/features/ingest/server/schema";
import * as sites from "~/features/sites/server/schema";

// Collects the feature tables. Nothing else belongs here.
export const schema = { ...auth, ...accessTokens, ...sites, ...ingest };
